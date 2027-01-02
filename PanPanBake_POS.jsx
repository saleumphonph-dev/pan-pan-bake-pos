/** @jsxRuntime classic */
/** @jsx drawEl */
/** @jsxFrag Fragment */
import { useState, useRef, useEffect, useCallback, useContext, createContext, useLayoutEffect, createElement, Fragment } from "react";
import { useWindowSize } from "./src/hooks/useWindowSize.js";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from "recharts";
import { supabase, syncOrder, syncShift, syncExpense, syncStaff, syncAttendance, syncRecipe, syncProduction, checkConnection, wipeAllCloudData, fetchSalesSince, fetchShiftsSince, fetchExpensesSince, fetchStaffSince, fetchAttendanceSince, fetchRecipesSince, fetchProductionSince, fetchRowIds, fetchSettingsMeta, fetchSettingValues, syncSetting, uploadMenuPhoto } from "./src/lib/supabase.js";
import { pushSupported, enablePush, disablePush, ensurePush, sendSalePush } from "./src/lib/push.js";

// ============================================================
// CONSTANTS
// ============================================================
// Bump this on every deploy so each device can confirm (Admin → ⚙️ ລະບົບ) which
// build it is actually running. If the printed receipt is still wrong but this
// version is current on the tablet, the problem is the print code, not caching.
const BUILD_VERSION = "2027.01.03-1";
const DEFAULT_SHOP_INFO = {
  name: "Pan Pan Bake", nameLao: "ຮ້ານ ແປນ ແປນ ເບກ",
  address: "ບ້ານທົ່ງສະໜາມ, ເມືອງຈັນທະບູລີ", addressEn: "Thongsanag Village, Chanthabouly District",
  city: "ນະຄອນຫຼວງວຽງຈັນ, ລາວ", phone: "020 XXXX XXXX",
  footer: "ຂອບໃຈທີ່ໃຊ້ບໍລິການ! • Thank you!",
  logo: "", // base64 data URL — printed at the top of the receipt (image/dialog mode)
  qrBank: "BCEL One", qrAccount: "PAN PAN BAKE", qrNumber: "010-12-XX-XXXXXXX-001",
};

const INITIAL_CATEGORIES = [
  { id: "bakery", label: "🥐 ເຂົ້າໜົມ", labelEn: "Bakery" },
  { id: "coffee", label: "☕ ກາເຟ", labelEn: "Coffee" },
  { id: "matcha", label: "🍵 ມັດຊາ", labelEn: "Matcha" },
  { id: "smoothie", label: "🥤 ສະມູດທີ", labelEn: "Smoothie" },
  { id: "drinks", label: "🧃 ເຄື່ອງດື່ມ", labelEn: "Drinks" },
];

// Categories that support add-ons (milk swap, extra shots, etc.).
// drink_foodpanda and drink_eget hold the same drinks at their app prices; orders taken
// off the apps need the same milk and sweetness choices as the counter.
const ADDON_CATEGORIES = ["coffee", "matcha", "smoothie", "drinks", "drink_foodpanda", "drink_eget"];

// Categories that support sweetness level selection (all drinks, no charge)
const DRINK_CATEGORIES = ["coffee", "matcha", "smoothie", "drinks", "drink_foodpanda", "drink_eget"];

// ============================================================
// LOOKS
// Colours in the screens are written var(--name, <original>). The classic look sets
// none of the names, so it always shows exactly the original colours. The other two
// set them on #root only: printed slips live outside it and never change.
// Icons: Lucide (ISC License, copyright Lucide Contributors 2022; portions Feather, MIT, Cole Bemis).
// ============================================================
const LOOKS = [
  { id:"classic", label:"ແບບເດີມ", bg:"#f4d03f", fg:"#1a1a2e" },
  { id:"french",  label:"ຝຣັ່ງ", bg:"#1d5a48", fg:"#f0d58c", font:"Federo&family=Noto+Serif+Lao:wght@400;600;700&family=Noto+Sans+Lao:wght@400;600;700" },
  { id:"pro",     label:"ໄວ", bg:"#dcebff", fg:"#0b4aa6", font:"Barlow+Semi+Condensed:wght@500;600;700&family=Noto+Sans+Lao:wght@400;600;700" },
];
const Look = createContext({ look:"classic", setLook:()=>{} });
const LOOK_CSS = `
html[data-look=french] #root{--ok:#0f7a37;--ok2:#0f6b31;--warn:#b8400a;--amber:#945200;--pink:#b0185a;--bad:#c01c1c;--cyan:#0e6f88;--sky:#0369a1;--bar:#143a30;--hi:#e6c878;--hi-soft:rgba(230,200,120,.16);--gold:#f0d58c;--nav:#b4cabf;--ink:#1c2b26;--ink2:#3a4a43;--mute:#566660;--faint:#5f6f68;--page:#e6ece9;--card:#fff;--panel:#f1f5f3;--line:#d2dcd7;--line2:#b7c5be;--soft:#eaf0ed;--softer:#f5f8f6;--price:#1f3c88;--price-soft:#e3e9f8;--cta:#143a30;--cta-ink:#f0d58c;--r:.45;--font:Federo,'Noto Sans Lao','Segoe UI',sans-serif;font-synthesis:none}
html[data-look=pro] #root{--ok:#0f7a37;--ok2:#0f6b31;--warn:#b8400a;--amber:#945200;--pink:#b0185a;--bad:#c01c1c;--cyan:#0e6f88;--sky:#0369a1;--bar:#1b2530;--hi:#9ad0ff;--hi-soft:rgba(154,208,255,.16);--gold:#9ad0ff;--nav:#b7c3cf;--ink:#15202b;--ink2:#33414e;--mute:#516070;--faint:#5d6b78;--page:#e6eaee;--card:#fff;--panel:#f1f4f7;--line:#d3dae1;--line2:#b9c4ce;--soft:#eaeef2;--softer:#f5f7f9;--price:#0b57c2;--price-soft:#dcebff;--cta:#0b7a43;--cta-ink:#fff;--r:.5;--font:'Barlow Semi Condensed','Noto Sans Lao','Segoe UI',sans-serif;font-variant-numeric:tabular-nums}
html[data-look] #root :is(button,input,select,textarea):focus-visible{outline:3px solid var(--price);outline-offset:1px}
.ppb-logo{color:var(--gold)}
.ppb-awning{flex-shrink:0;height:24px;position:relative;z-index:3;margin-bottom:-6px;filter:drop-shadow(0 2px 1px rgba(20,40,34,.28));background:linear-gradient(90deg,var(--aw) 50%,#fbfaf4 0) 0 0/56px 11px repeat-x,radial-gradient(circle at 14px 10px,var(--aw) 13.6px,transparent 14px) 0 0/56px 24px repeat-x,radial-gradient(circle at 42px 10px,#fbfaf4 13.6px,transparent 14px) 0 0/56px 24px repeat-x}
#root .ppb-etal{display:flex;flex-direction:column;align-items:center;padding:0 0 10px;border:1px solid var(--line);border-radius:5px;background:#fff;color:var(--ink);overflow:hidden;text-align:center}
.ppb-etal img{width:100%;object-fit:cover;display:block}
.ppb-etal .ph{width:100%;display:flex;align-items:center;justify-content:center;background:var(--softer)}
.ppb-etal .tag{margin:-17px 0 9px;padding:4px 11px 3px;background:#fff;color:var(--price);border:1px solid var(--price);border-radius:5px;box-shadow:0 0 0 2px #fff,0 0 0 3.5px var(--price),0 3px 6px 2px rgba(20,40,34,.25);line-height:1.25;white-space:nowrap;position:relative}
.ppb-etal .en{line-height:1.2;padding:0 6px}
.ppb-etal .la{line-height:1.45;padding:0 6px;color:var(--mute);font-family:'Noto Serif Lao','Noto Sans Lao',serif}
#root .ppb-tile{position:relative;display:flex;align-items:center;gap:8px;padding:6px 8px 6px 11px;text-align:left;background:#fff;color:var(--ink);border:1px solid var(--line);border-radius:6px;overflow:hidden}
.ppb-tile::before{content:"";position:absolute;inset:0 auto 0 0;width:5px;background:var(--g)}
#root .ppb-tile:active{background:var(--price-soft)}
.ppb-tile img,.ppb-tile .ph{flex-shrink:0;object-fit:cover;border-radius:4px}
.ppb-tile .ph{display:flex;align-items:center;justify-content:center;background:var(--soft)}
.ppb-tile .tx{min-width:0;flex:1;display:flex;flex-direction:column}
.ppb-tile b{font-weight:700;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ppb-tile small{color:var(--mute);line-height:1.25;font-weight:500;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ppb-tile i{font-style:normal;font-weight:700;color:var(--price);line-height:1.35}
.ppb-tile .n{position:absolute;top:0;right:0;min-width:26px;height:26px;padding:0 6px;box-sizing:border-box;border-radius:0 0 0 8px;background:var(--cta);color:#fff;font-weight:700;font-size:16px;line-height:26px;text-align:center}
.ppb-rail{width:86px;flex-shrink:0;overflow-y:auto;scrollbar-width:none;background:#fff;border-right:1px solid var(--line);display:flex;flex-direction:column}
#root .ppb-rail button{flex:1 0 56px;max-height:72px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;border-bottom:1px solid var(--soft);border-left:5px solid var(--g);border-radius:0;background:#fff;color:var(--ink);font-size:13px;font-weight:600;line-height:1.3;padding:2px}
.ppb-rail button svg{color:var(--g)}
#root .ppb-rail button[aria-pressed=true]{background:var(--bar);color:#fff}
.ppb-rail button[aria-pressed=true] svg{color:#fff}

@media (min-width:500px) and (max-width:900px){html[data-look=pro] #root .ppb-cats svg{display:none}html[data-look=pro] #root .ppb-cats button{padding:0 11px !important}}
`;
function applyLook(id) {
  const l = LOOKS.find(x => x.id === id), d = document;
  if (id === "classic") d.documentElement.removeAttribute("data-look"); else d.documentElement.dataset.look = id;
  if (id !== "classic" && !d.getElementById("ppb-look")) { const e = d.createElement("style"); e.id = "ppb-look"; e.textContent = LOOK_CSS; d.head.appendChild(e); }
  // Lettering comes from Google Fonts and is kept by the browser; without internet the
  // device's own font is used.
  if (l.font && !d.getElementById("ppb-font-"+id)) { const e = d.createElement("link"); e.id = "ppb-font-"+id; e.rel = "stylesheet"; e.href = `https://fonts.googleapis.com/css2?family=${l.font}&display=swap`; d.head.appendChild(e); }
}
const ICONS = {"store": "<path d='m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7'/><path d='M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8'/><path d='M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4'/><path d='M2 7h20'/><path d='M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7'/>", "shift": "<circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/>", "dashboard": "<rect width='7' height='9' x='3' y='3' rx='1'/><rect width='7' height='5' x='14' y='3' rx='1'/><rect width='7' height='9' x='14' y='12' rx='1'/><rect width='7' height='5' x='3' y='16' rx='1'/>", "report": "<path d='M3 3v16a2 2 0 0 0 2 2h16'/><path d='m19 9-5 5-4-4-3 3'/>", "history": "<path d='M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z'/><path d='M14 8H8'/><path d='M16 12H8'/><path d='M13 16H8'/>", "staff": "<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M22 21v-2a4 4 0 0 0-3-3.87'/><path d='M16 3.13a4 4 0 0 1 0 7.75'/>", "production": "<path d='M2 22 16 8'/><path d='M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z'/><path d='M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z'/><path d='M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z'/><path d='M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z'/><path d='M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z'/><path d='M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z'/><path d='M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z'/>", "recipe": "<rect width='16' height='20' x='4' y='2' rx='2'/><line x1='8' x2='16' y1='6' y2='6'/><line x1='16' x2='16' y1='14' y2='18'/><path d='M16 10h.01'/><path d='M12 10h.01'/><path d='M8 10h.01'/><path d='M12 14h.01'/><path d='M8 14h.01'/><path d='M12 18h.01'/><path d='M8 18h.01'/>", "accounting": "<path d='M2 6h4'/><path d='M2 10h4'/><path d='M2 14h4'/><path d='M2 18h4'/><rect width='16' height='20' x='4' y='2' rx='2'/><path d='M9.5 8h5'/><path d='M9.5 12H16'/><path d='M9.5 16H14'/>", "admin": "<path d='M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z'/><circle cx='12' cy='12' r='3'/>", "cart": "<circle cx='8' cy='21' r='1'/><circle cx='19' cy='21' r='1'/><path d='M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12'/>", "park": "<rect width='8' height='4' x='8' y='2' rx='1' ry='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M12 11h4'/><path d='M12 16h4'/><path d='M8 11h.01'/><path d='M8 16h.01'/>", "trash": "<path d='M3 6h18'/><path d='M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6'/><path d='M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'/><line x1='10' x2='10' y1='11' y2='17'/><line x1='14' x2='14' y1='11' y2='17'/>", "cash": "<rect width='20' height='12' x='2' y='6' rx='2'/><circle cx='12' cy='12' r='2'/><path d='M6 12h.01M18 12h.01'/>", "transfer": "<line x1='3' x2='21' y1='22' y2='22'/><line x1='6' x2='6' y1='18' y2='11'/><line x1='10' x2='10' y1='18' y2='11'/><line x1='14' x2='14' y1='18' y2='11'/><line x1='18' x2='18' y1='18' y2='11'/><polygon points='12 2 20 7 4 7'/>", "qr": "<rect width='5' height='5' x='3' y='3' rx='1'/><rect width='5' height='5' x='16' y='3' rx='1'/><rect width='5' height='5' x='3' y='16' rx='1'/><path d='M21 16h-3a2 2 0 0 0-2 2v3'/><path d='M21 21v.01'/><path d='M12 7v3a2 2 0 0 1-2 2H7'/><path d='M3 12h.01'/><path d='M12 3h.01'/><path d='M12 16v.01'/><path d='M16 12h1'/><path d='M21 12v.01'/><path d='M12 21v-1'/>", "foc": "<rect x='3' y='8' width='18' height='4' rx='1'/><path d='M12 8v13'/><path d='M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7'/><path d='M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5'/>", "eget": "<circle cx='18.5' cy='17.5' r='3.5'/><circle cx='5.5' cy='17.5' r='3.5'/><circle cx='15' cy='5' r='1'/><path d='M12 17.5V14l-3-3 4-3 2 3h2'/>", "foodpanda": "<path d='M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z'/><path d='M12 22V12'/><path d='m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7'/><path d='m7.5 4.27 9 5.15'/>", "flame": "<path d='M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z'/>", "all": "<rect width='7' height='7' x='3' y='3' rx='1'/><rect width='7' height='7' x='14' y='3' rx='1'/><rect width='7' height='7' x='14' y='14' rx='1'/><rect width='7' height='7' x='3' y='14' rx='1'/>", "phone": "<rect width='14' height='20' x='5' y='2' rx='2' ry='2'/><path d='M12 18h.01'/>", "tablet": "<rect width='16' height='20' x='4' y='2' rx='2' ry='2'/><line x1='12' x2='12.01' y1='18' y2='18'/>", "desktop": "<rect width='20' height='14' x='2' y='3' rx='2'/><line x1='8' x2='16' y1='21' y2='21'/><line x1='12' x2='12' y1='17' y2='21'/>", "user": "<path d='M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2'/><circle cx='12' cy='7' r='4'/>", "more": "<circle cx='12' cy='12' r='1'/><circle cx='19' cy='12' r='1'/><circle cx='5' cy='12' r='1'/>", "plus": "<path d='M5 12h14'/><path d='M12 5v14'/>", "croissant": "<path d='m4.6 13.11 5.79-3.21c1.89-1.05 4.79 1.78 3.71 3.71l-3.22 5.81C8.8 23.16.79 15.23 4.6 13.11Z'/><path d='m10.5 9.5-1-2.29C9.2 6.48 8.8 6 8 6H4.5C2.79 6 2 6.5 2 8.5a7.71 7.71 0 0 0 2 4.83'/><path d='M8 6c0-1.55.24-4-2-4-2 0-2.5 2.17-2.5 4'/><path d='m14.5 13.5 2.29 1c.73.3 1.21.7 1.21 1.5v3.5c0 1.71-.5 2.5-2.5 2.5a7.71 7.71 0 0 1-4.83-2'/><path d='M18 16c1.55 0 4-.24 4 2 0 2-2.17 2.5-4 2.5'/>", "cake": "<circle cx='9' cy='7' r='2'/><path d='M7.2 7.9 3 11v9c0 .6.4 1 1 1h16c.6 0 1-.4 1-1v-9c0-2-3-6-7-8l-3.6 2.6'/><path d='M16 13H3'/><path d='M16 17H3'/>", "cookie": "<path d='M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5'/><path d='M8.5 8.5v.01'/><path d='M16 15.5v.01'/><path d='M12 12v.01'/><path d='M11 17v.01'/><path d='M7 14v.01'/>", "choux": "<path d='M20.5 10a2.5 2.5 0 0 1-2.4-3H18a2.95 2.95 0 0 1-2.6-4.4 10 10 0 1 0 6.3 7.1c-.3.2-.8.3-1.2.3'/><circle cx='12' cy='12' r='3'/>", "coffee": "<path d='M10 2v2'/><path d='M14 2v2'/><path d='M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1'/><path d='M6 2v2'/>", "matcha": "<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'/><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'/>", "smoothie": "<path d='M2 17a5 5 0 0 0 10 0c0-2.76-2.5-5-5-3-2.5-2-5 .24-5 3Z'/><path d='M12 17a5 5 0 0 0 10 0c0-2.76-2.5-5-5-3-2.5-2-5 .24-5 3Z'/><path d='M7 14c3.22-2.91 4.29-8.75 5-12 1.66 2.38 4.94 9 5 12'/><path d='M22 9c-4.29 0-7.14-2.33-10-7 5.71 0 10 4.67 10 7Z'/>", "drinks": "<path d='m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8'/><path d='M5 8h14'/><path d='M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0'/><path d='m12 8 1-6h2'/>", "bread": "<path d='m2.37 11.223 8.372-6.777a2 2 0 0 1 2.516 0l8.371 6.777'/><path d='M21 15a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.25'/><path d='M3 15a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h9'/><path d='m6.67 15 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2'/><rect width='20' height='4' x='2' y='11' rx='1'/>", "sourdough": "<path d='M2 22 16 8'/><path d='M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z'/><path d='M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z'/><path d='M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z'/><path d='M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z'/><path d='M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z'/><path d='M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z'/><path d='M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z'/>", "shio": "<path d='M14 11a2 2 0 1 1-4 0 4 4 0 0 1 8 0 6 6 0 0 1-12 0 8 8 0 0 1 16 0 10 10 0 1 1-20 0 11.93 11.93 0 0 1 2.42-7.22 2 2 0 1 1 3.16 2.44'/>", "tart": "<path d='M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z'/><path d='M21.21 15.89A10 10 0 1 1 8 2.83'/>", "other": "<path d='M18.6 14.4c.8-.8.8-2 0-2.8l-8.1-8.1a4.95 4.95 0 1 0-7.1 7.1l8.1 8.1c.9.7 2.1.7 2.9-.1Z'/><path d='m22 22-5.5-5.5'/>", "special": "<rect x='3' y='8' width='18' height='4' rx='1'/><path d='M12 8v13'/><path d='M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7'/><path d='M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5'/>"};
const TAB_ICON = { __popular__:"flame", bakery:"croissant", __drinks__:"coffee", coffee:"coffee", matcha:"matcha", smoothie:"smoothie", drinks:"drinks", cake:"cake", food_panda:"croissant", drink_foodpanda:"drinks", eget:"croissant", drink_eget:"drinks", sales:"special", office_price:"staff" };
const GROUP_ICON = { shio:"shio", croissant:"croissant", tart:"tart", choux:"choux", cookie:"cookie", bread:"bread", sourdough:"sourdough", cake:"cake", other:"other", special:"special", coffee:"coffee", matcha:"matcha", smoothie:"smoothie", drinks:"drinks" };
// One fixed colour per product type, so a type is found by colour before it is read.
const GROUP_TINT = { all:"#15202B", shio:"#2F6FB3", croissant:"#E3A008", tart:"#E2571C", choux:"#0E8F8A", cookie:"#7B4B2A", bread:"#6C7A89", sourdough:"#5E8C31", cake:"#CF3F78", other:"#7D55C7", special:"#B3261E", coffee:"#7B4B2A", matcha:"#5E8C31", smoothie:"#CF3F78", drinks:"#2F6FB3" };
// Every other screen: the code below keeps its emojis, and drawEl() (used for all JSX in this
// file) draws them as line icons in the two new looks. In the classic look it does nothing.
Object.assign(ICONS, {"x-cake": "<path d='M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8'/><path d='M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1'/><path d='M2 21h20'/><path d='M7 8v3'/><path d='M12 8v3'/><path d='M17 8v3'/><path d='M7 4h.01'/><path d='M12 4h.01'/><path d='M17 4h.01'/>", "house": "<path d='M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8'/><path d='M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/>", "ban": "<circle cx='12' cy='12' r='10'/><path d='m4.9 4.9 14.2 14.2'/>", "droplet": "<path d='M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z'/>", "milk": "<path d='M8 2h8'/><path d='M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2'/><path d='M7 15a6.472 6.472 0 0 1 5 0 6.47 6.47 0 0 0 5 0'/>", "pizza": "<path d='m12 14-1 1'/><path d='m13.75 18.25-1.25 1.42'/><path d='M17.775 5.654a15.68 15.68 0 0 0-12.121 12.12'/><path d='M18.8 9.3a1 1 0 0 0 2.1 7.7'/><path d='M21.964 20.732a1 1 0 0 1-1.232 1.232l-18-5a1 1 0 0 1-.695-1.232A19.68 19.68 0 0 1 15.732 2.037a1 1 0 0 1 1.232.695z'/>", "ice-cream-cone": "<path d='m7 11 4.08 10.35a1 1 0 0 0 1.84 0L17 11'/><path d='M17 7A5 5 0 0 0 7 7'/><path d='M17 7a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4'/>", "snowflake": "<path d='m10 20-1.25-2.5L6 18'/><path d='M10 4 8.75 6.5 6 6'/><path d='m14 20 1.25-2.5L18 18'/><path d='m14 4 1.25 2.5L18 6'/><path d='m17 21-3-6h-4'/><path d='m17 3-3 6 1.5 3'/><path d='M2 12h6.5L10 9'/><path d='m20 10-1.5 2 1.5 2'/><path d='M22 12h-6.5L14 15'/><path d='m4 10 1.5 2L4 14'/><path d='m7 21 3-6-1.5-3'/><path d='m7 3 3 6h4'/>", "candy": "<path d='m9.5 7.5-2 2a4.95 4.95 0 1 0 7 7l2-2a4.95 4.95 0 1 0-7-7Z'/><path d='M14 6.5v10'/><path d='M10 7.5v10'/><path d='m16 7 1-5 1.37.68A3 3 0 0 0 19.7 3H21v1.3c0 .46.1.92.32 1.33L22 7l-5 1'/><path d='m8 17-1 5-1.37-.68A3 3 0 0 0 4.3 21H3v-1.3a3 3 0 0 0-.32-1.33L2 17l5-1'/>", "banana": "<path d='M4 13c3.5-2 8-2 10 2a5.5 5.5 0 0 1 8 5'/><path d='M5.15 17.89c5.52-1.52 8.65-6.89 7-12C11.55 4 11.5 2 13 2c3.22 0 5 5.5 5 8 0 6.5-4.2 12-10.49 12C5.11 22 2 22 2 20c0-1.5 1.14-1.55 3.15-2.11Z'/>", "citrus": "<path d='M21.66 17.67a1.08 1.08 0 0 1-.04 1.6A12 12 0 0 1 4.73 2.38a1.1 1.1 0 0 1 1.61-.04z'/><path d='M19.65 15.66A8 8 0 0 1 8.35 4.34'/><path d='m14 10-5.5 5.5'/><path d='M14 17.85V10H6.15'/>", "apple": "<path d='M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z'/><path d='M10 2c1 .5 2 2 2 5'/>", "grape": "<path d='M22 5V2l-5.89 5.89'/><circle cx='16.6' cy='15.89' r='3'/><circle cx='8.11' cy='7.4' r='3'/><circle cx='12.35' cy='11.65' r='3'/><circle cx='13.91' cy='5.85' r='3'/><circle cx='18.15' cy='10.09' r='3'/><circle cx='6.56' cy='13.2' r='3'/><circle cx='10.8' cy='17.44' r='3'/><circle cx='5' cy='19' r='3'/>", "nut": "<path d='M12 4V2'/><path d='M5 10v4a7.004 7.004 0 0 0 5.277 6.787c.412.104.802.292 1.102.592L12 22l.621-.621c.3-.3.69-.488 1.102-.592A7.003 7.003 0 0 0 19 14v-4'/><path d='M12 4C8 4 4.5 6 4 8c-.243.97-.919 1.952-2 3 1.31-.082 1.972-.29 3-1 .54.92.982 1.356 2 2 1.452-.647 1.954-1.098 2.5-2 .595.995 1.151 1.427 2.5 2 1.31-.621 1.862-1.058 2.5-2 .629.977 1.162 1.423 2.5 2 1.209-.548 1.68-.967 2-2 1.032.916 1.683 1.157 3 1-1.297-1.036-1.758-2.03-2-3-.5-2-4-4-8-4Z'/>", "carrot": "<path d='M2.27 21.7s9.87-3.5 12.73-6.36a4.5 4.5 0 0 0-6.36-6.37C5.77 11.84 2.27 21.7 2.27 21.7zM8.64 14l-2.05-2.04M15.34 15l-2.46-2.46'/><path d='M22 9s-1.33-2-3.5-2C16.86 7 15 9 15 9s1.33 2 3.5 2S22 9 22 9z'/><path d='M15 2s-2 1.33-2 3.5S15 9 15 9s2-1.84 2-3.5C17 3.33 15 2 15 2z'/>", "square": "<rect width='18' height='18' x='3' y='3' rx='2'/>", "soup": "<path d='M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z'/><path d='M7 21h10'/><path d='M19.5 12 22 6'/><path d='M16.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.73 1.62'/><path d='M11.25 3c.27.1.8.53.74 1.36-.05.83-.93 1.2-.98 2.02-.06.78.33 1.24.72 1.62'/><path d='M6.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.74 1.62'/>", "utensils": "<path d='M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2'/><path d='M7 2v20'/><path d='M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7'/>", "satellite-dish": "<path d='M4 10a7.31 7.31 0 0 0 10 10Z'/><path d='m9 15 3-3'/><path d='M17 13a6 6 0 0 0-6-6'/><path d='M21 13A10 10 0 0 0 11 3'/>", "shield": "<path d='M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z'/>", "megaphone": "<path d='m3 11 18-5v12L3 14v-3z'/><path d='M11.6 16.8a3 3 0 1 1-5.8-1.6'/>", "spray-can": "<path d='M3 3h.01'/><path d='M7 5h.01'/><path d='M11 7h.01'/><path d='M3 7h.01'/><path d='M7 9h.01'/><path d='M3 11h.01'/><rect width='4' height='4' x='15' y='5'/><path d='m19 9 2 2v10c0 .6-.4 1-1 1h-6c-.6 0-1-.4-1-1V11l2-2'/><path d='m13 14 8-2'/><path d='m13 19 8-2'/>", "wrench": "<path d='M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z'/>", "triangle-alert": "<path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3'/><path d='M12 9v4'/><path d='M12 17h.01'/>", "printer": "<path d='M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2'/><path d='M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6'/><rect x='6' y='14' width='12' height='8' rx='1'/>", "circle-check": "<circle cx='12' cy='12' r='10'/><path d='m9 12 2 2 4-4'/>", "bell": "<path d='M10.268 21a2 2 0 0 0 3.464 0'/><path d='M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326'/>", "bell-off": "<path d='M10.268 21a2 2 0 0 0 3.464 0'/><path d='M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742'/><path d='m2 2 20 20'/><path d='M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05'/>", "refresh-cw": "<path d='M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8'/><path d='M21 3v5h-5'/><path d='M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16'/><path d='M8 16H3v5'/>", "pencil": "<path d='M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z'/><path d='m15 5 4 4'/>", "circle-x": "<circle cx='12' cy='12' r='10'/><path d='m15 9-6 6'/><path d='m9 9 6 6'/>", "sparkles": "<path d='M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z'/><path d='M20 3v4'/><path d='M22 5h-4'/><path d='M4 17v2'/><path d='M5 18H3'/>", "lock": "<rect width='18' height='11' x='3' y='11' rx='2' ry='2'/><path d='M7 11V7a5 5 0 0 1 10 0v4'/>", "lock-open": "<rect width='18' height='11' x='3' y='11' rx='2' ry='2'/><path d='M7 11V7a5 5 0 0 1 9.9-1'/>", "square-pen": "<path d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/><path d='M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'/>", "sunrise": "<path d='M12 2v8'/><path d='m4.93 10.93 1.41 1.41'/><path d='M2 18h2'/><path d='M20 18h2'/><path d='m19.07 10.93-1.41 1.41'/><path d='M22 22H2'/><path d='m8 6 4-4 4 4'/><path d='M16 18a4 4 0 0 0-8 0'/>", "chart-column": "<path d='M3 3v16a2 2 0 0 0 2 2h16'/><path d='M18 17V9'/><path d='M13 17V5'/><path d='M8 17v-3'/>", "trending-up": "<polyline points='22 7 13.5 15.5 8.5 10.5 2 17'/><polyline points='16 7 22 7 22 13'/>", "coins": "<circle cx='8' cy='8' r='6'/><path d='M18.09 10.37A6 6 0 1 1 10.34 18'/><path d='M7 6h1v4'/><path d='m16.71 13.88.7.71-2.82 2.82'/>", "hand-coins": "<path d='M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17'/><path d='m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9'/><path d='m2 16 6 6'/><circle cx='16' cy='9' r='2.9'/><circle cx='6' cy='5' r='3'/>", "credit-card": "<rect width='20' height='14' x='2' y='5' rx='2'/><line x1='2' x2='22' y1='10' y2='10'/>", "calendar": "<path d='M8 2v4'/><path d='M16 2v4'/><rect width='18' height='18' x='3' y='4' rx='2'/><path d='M3 10h18'/>", "calendar-days": "<path d='M8 2v4'/><path d='M16 2v4'/><rect width='18' height='18' x='3' y='4' rx='2'/><path d='M3 10h18'/><path d='M8 14h.01'/><path d='M12 14h.01'/><path d='M16 14h.01'/><path d='M8 18h.01'/><path d='M12 18h.01'/><path d='M16 18h.01'/>", "save": "<path d='M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z'/><path d='M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7'/><path d='M7 3v4a1 1 0 0 0 1 1h7'/>", "building-2": "<path d='M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z'/><path d='M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2'/><path d='M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2'/><path d='M10 6h4'/><path d='M10 10h4'/><path d='M10 14h4'/><path d='M10 18h4'/>", "key-round": "<path d='M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z'/><circle cx='16.5' cy='7.5' r='.5' fill='currentColor'/>", "search": "<circle cx='11' cy='11' r='8'/><path d='m21 21-4.3-4.3'/>", "pin": "<path d='M12 17v5'/><path d='M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z'/>", "zap": "<path d='M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z'/>", "alarm-clock": "<circle cx='12' cy='13' r='8'/><path d='M12 9v4l2 2'/><path d='M5 3 2 6'/><path d='m22 6-3-3'/><path d='M6.38 18.7 4 21'/><path d='M17.64 18.67 20 21'/>", "timer": "<line x1='10' x2='14' y1='2' y2='2'/><line x1='12' x2='15' y1='14' y2='11'/><circle cx='12' cy='14' r='8'/>", "hourglass": "<path d='M5 22h14'/><path d='M5 2h14'/><path d='M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22'/><path d='M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2'/>", "arrow-down": "<path d='M12 5v14'/><path d='m19 12-7 7-7-7'/>", "arrow-up": "<path d='m5 12 7-7 7 7'/><path d='M12 19V5'/>", "camera": "<path d='M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z'/><circle cx='12' cy='13' r='3'/>", "image": "<rect width='18' height='18' x='3' y='3' rx='2' ry='2'/><circle cx='9' cy='9' r='2'/><path d='m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'/>", "pause": "<rect x='14' y='4' width='4' height='16' rx='1'/><rect x='6' y='4' width='4' height='16' rx='1'/>", "eye-off": "<path d='M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49'/><path d='M14.084 14.158a3 3 0 0 1-4.242-4.242'/><path d='M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143'/><path d='m2 2 20 20'/>", "eye": "<path d='M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0'/><circle cx='12' cy='12' r='3'/>", "tree-palm": "<path d='M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4'/><path d='M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3'/><path d='M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35'/><path d='M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14'/>", "thermometer": "<path d='M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z'/>", "rotate-cw": "<path d='M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8'/><path d='M21 3v5h-5'/>", "palette": "<circle cx='13.5' cy='6.5' r='.5' fill='currentColor'/><circle cx='17.5' cy='10.5' r='.5' fill='currentColor'/><circle cx='8.5' cy='7.5' r='.5' fill='currentColor'/><circle cx='6.5' cy='12.5' r='.5' fill='currentColor'/><path d='M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z'/>", "heart": "<path d='M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'/>", "sun": "<circle cx='12' cy='12' r='4'/><path d='M12 2v2'/><path d='M12 20v2'/><path d='m4.93 4.93 1.41 1.41'/><path d='m17.66 17.66 1.41 1.41'/><path d='M2 12h2'/><path d='M20 12h2'/><path d='m6.34 17.66-1.41 1.41'/><path d='m19.07 4.93-1.41 1.41'/>", "moon": "<path d='M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'/>", "shopping-basket": "<path d='m15 11-1 9'/><path d='m19 11-4-7'/><path d='M2 11h20'/><path d='m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4'/><path d='M4.5 15.5h15'/><path d='m5 11 4-7'/><path d='m9 11 1 9'/>", "trophy": "<path d='M6 9H4.5a2.5 2.5 0 0 1 0-5H6'/><path d='M18 9h1.5a2.5 2.5 0 0 0 0-5H18'/><path d='M4 22h16'/><path d='M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22'/><path d='M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22'/><path d='M18 2H6v7a6 6 0 0 0 12 0V2Z'/>", "bot": "<path d='M12 8V4H8'/><rect width='16' height='12' x='4' y='8' rx='2'/><path d='M2 14h2'/><path d='M20 14h2'/><path d='M15 13v2'/><path d='M9 13v2'/>", "cloud": "<path d='M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z'/>", "folder-open": "<path d='m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2'/>", "upload": "<path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='17 8 12 3 7 8'/><line x1='12' x2='12' y1='3' y2='15'/>", "tag": "<path d='M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z'/><circle cx='7.5' cy='7.5' r='.5' fill='currentColor'/>", "lightbulb": "<path d='M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5'/><path d='M9 18h6'/><path d='M10 22h4'/>", "ruler": "<path d='M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z'/><path d='m14.5 12.5 2-2'/><path d='m11.5 9.5 2-2'/><path d='m8.5 6.5 2-2'/><path d='m17.5 15.5 2-2'/>", "file-text": "<path d='M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z'/><path d='M14 2v4a2 2 0 0 0 2 2h4'/><path d='M10 9H8'/><path d='M16 13H8'/><path d='M16 17H8'/>", "a-large-small": "<path d='M21 14h-5'/><path d='M16 16v-3.5a2.5 2.5 0 0 1 5 0V16'/><path d='M4.5 13h6'/><path d='m3 16 4.5-9 4.5 9'/>", "delete": "<path d='M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z'/><path d='m12 9 6 6'/><path d='m18 9-6 6'/>", "badge-percent": "<path d='M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z'/><path d='m15 9-6 6'/><path d='M9 9h.01'/><path d='M15 15h.01'/>", "info": "<circle cx='12' cy='12' r='10'/><path d='M12 16v-4'/><path d='M12 8h.01'/>", "play": "<polygon points='6 3 20 12 6 21 6 3'/>", "dot": "<circle cx='12' cy='12' r='7' fill='currentColor' stroke='none'/>"});
const EMOJI = {"🥐": "croissant", "☕": "coffee", "🍵": "matcha", "🍃": "matcha", "🥤": "drinks", "🧃": "drinks", "🧂": "shio", "🥧": "tart", "🍩": "choux", "🍪": "cookie", "🍞": "bread", "🥖": "croissant", "🫓": "sourdough", "🌾": "sourdough", "🍰": "cake", "🎂": "cake", "🥮": "cookie", "🍮": "cake", "🍡": "other", "🎁": "special", "🏠": "house", "🐼": "foodpanda", "📦": "foodpanda", "🛵": "eget", "🚫": "ban", "🍯": "droplet", "💧": "droplet", "🥛": "milk", "🧀": "pizza", "🍦": "ice-cream-cone", "🧊": "snowflake", "🍫": "candy", "🍬": "candy", "🍓": "smoothie", "🫐": "smoothie", "🍌": "banana", "🍍": "citrus", "🍋": "citrus", "🍊": "citrus", "🍎": "apple", "🥭": "apple", "🍇": "grape", "🍉": "citrus", "🥥": "nut", "🥕": "carrot", "🟫": "square", "🥣": "soup", "🍱": "utensils", "👥": "staff", "👤": "user", "📡": "satellite-dish", "🛡": "shield", "📢": "megaphone", "📣": "megaphone", "🧽": "spray-can", "🔧": "wrench", "⚠": "triangle-alert", "📲": "phone", "📱": "phone", "💻": "desktop", "🖨": "printer", "✅": "circle-check", "📋": "park", "🗑": "trash", "🔔": "bell", "🔕": "bell-off", "🔄": "refresh-cw", "🏦": "transfer", "🔥": "flame", "✏": "pencil", "📒": "accounting", "❌": "circle-x", "✨": "sparkles", "🔒": "lock", "🔓": "lock-open", "🧾": "history", "⚙": "admin", "📝": "square-pen", "🌅": "sunrise", "📊": "chart-column", "📈": "trending-up", "💰": "coins", "💸": "hand-coins", "💵": "cash", "💳": "credit-card", "📅": "calendar", "🗓": "calendar-days", "💾": "save", "🏪": "store", "🏢": "building-2", "🔑": "key-round", "🌗": "shift", "🔍": "search", "🛒": "cart", "📌": "pin", "⚡": "zap", "⏰": "alarm-clock", "⏱": "timer", "⏳": "hourglass", "🧮": "recipe", "🔽": "arrow-down", "🔼": "arrow-up", "⬇": "arrow-down", "📷": "camera", "🖼": "image", "⏸": "pause", "🙈": "eye-off", "👁": "eye", "🏖": "sofa", "🌴": "tree-palm", "🤒": "thermometer", "🌀": "rotate-cw", "🎨": "palette", "❤": "heart", "☀": "sun", "🌙": "moon", "🧺": "shopping-basket", "🏆": "trophy", "🤖": "bot", "➕": "plus", "☁": "cloud", "📂": "folder-open", "📤": "upload", "🏷": "tag", "💡": "lightbulb", "📏": "ruler", "📄": "file-text", "🔠": "a-large-small", "⌫": "delete", "‼": "badge-percent", "ℹ": "info", "▶": "play", "🟢": "dot", "🟡": "dot", "🔴": "dot", "⚪": "dot"};
const DOT = { "🟢":"#16a34a", "🟡":"#d9a406", "🔴":"#dc2626", "⚪":"#9ca3af" };
ICONS.sofa = "<path d='M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3'/><path d='M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z'/><path d='M4 18v2'/><path d='M20 18v2'/><path d='M12 4v9'/>";
const EMOJI_RX = new RegExp(`(${Object.keys(EMOJI).join("|")})\\uFE0F?`, "u");
const NO_ICON = new Set(["option","title","textarea","text","tspan","style"]);
let lookNow = "classic";
const stripEmoji = (t) => t.split(EMOJI_RX).filter((_, i) => i%2===0).join("").replace(/ {2,}/g, " ").trim();
function emojiIcon(e, alone, tight) {
  return createElement("svg", { ...(alone ? { role:"img", "aria-label":EMOJI[e] } : { "aria-hidden":true }), "data-i":EMOJI[e], width:"1.2em", height:"1.2em", viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", strokeWidth:lookNow==="pro"?2.1:1.6, strokeLinecap:"round", strokeLinejoin:"round", style:{ verticalAlign:"-0.2em",flexShrink:0,color:DOT[e],marginRight:tight?"0.25em":undefined }, dangerouslySetInnerHTML:{ __html:ICONS[EMOJI[e]] } });
}
function withIcons(kid, plainText) {
  if (Array.isArray(kid)) return kid.some(k => typeof k === "string" && EMOJI_RX.test(k)) ? createElement(Fragment, null, ...kid.map(k => withIcons(k, plainText))) : kid;
  if (typeof kid !== "string" || !EMOJI_RX.test(kid)) return kid;
  if (plainText) return stripEmoji(kid);
  const parts = kid.split(EMOJI_RX);
  if (parts.length === 3 && !parts[0].trim() && !parts[2].trim()) return emojiIcon(parts[1], true);
  return createElement("span", null, ...parts.map((t, i) => i%2 ? emojiIcon(t, false, /^[^\s]/u.test(parts[i+1])) : t));
}
function drawEl(type, props, ...kids) {
  if (lookNow === "classic" || (typeof type !== "string" && type !== Fragment)) return createElement(type, props, ...kids);
  const p = props && { ...props };
  for (const k of ["placeholder","title"]) if (p && typeof p[k] === "string" && EMOJI_RX.test(p[k])) p[k] = stripEmoji(p[k]);
  return createElement(type, p, ...kids.map(k => withIcons(k, NO_ICON.has(type))));
}
const noEmoji = (t) => String(t||"").replace(/^[^\p{L}\p{N}]+/u, "");
// The emoji in the classic look, a line icon in the others.
function Ico({ n, e = null, s = 18 }) {
  const { look } = useContext(Look);
  if (look === "classic" || !ICONS[n]) return e;
  return <svg aria-hidden="true" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={look==="pro"?2.1:1.6} strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign:"-0.2em",flexShrink:0 }} dangerouslySetInnerHTML={{ __html:ICONS[n] }} />;
}
function Lab({ n, t }) {
  const { look } = useContext(Look);
  if (look === "classic") return t;
  return <>{n && look==="pro" && <><Ico n={n} />{" "}</>}{noEmoji(t)}</>;
}

// ── Menu groups ──
// The bakery tab outgrew one flat grid, so the POS shows a second row of chips.
// Items keep their category (reports, production and exports rely on it); the group
// is worked out from the name so new items sort themselves. item.group overrides it
// when the guess is wrong.
const GROUPED_CATEGORIES = ["bakery", "food_panda", "eget", "sales"];
const MENU_GROUPS = [   // in the order the cashier sees them
  { id: "shio",      label: "🧂 ຊິໂອະປັງ" },
  { id: "croissant", label: "🥐 ຄົວຊ໋ອງ" },
  { id: "tart",      label: "🥧 ທາດ/ພາຍ" },
  { id: "choux",     label: "🍩 ເອແຄ" },
  { id: "cookie",    label: "🍪 ຄຸກກີ້" },
  { id: "bread",     label: "🍞 ປັງ" },
  { id: "sourdough", label: "🫓 ຊາວໂດ" },
  { id: "cake",      label: "🍰 ເຄັກ" },
  { id: "other",     label: "🍡 ອື່ນໆ" },
  { id: "special",   label: "🎁 ພິເສດ" },
];
// First match wins, so specific names come before broad ones like "cake" and "ປັງ".
// The Lao patterns include the spelling variants already in the menu.
const GROUP_RULES = [
  ["shio",      /shio|siopan|ຊິໂອະ|ປັງເກືອ/i],
  ["special",   /gift|ຂອງຂວັນ|ມັດຈຳ|\d\s*(ກ້ອນ|ກ່ອງ)\)|\d\s*p\b/i],
  ["sourdough", /sourdough|ຊາວໂດ/i],
  ["other",     /tteok|ຕ໋ອກ|dou?g?h?nut|ໂດນັດ/i],
  ["croissant", /croissant|ຄົວຊ|pain sui|ປັງສະວິດ|butterfly/i],
  ["choux",     /eclair|cream puff|choux|ເອແຄ|ເອເເຄ|ຄີມພັບ|ຄຮີມພັບ|ຄຣີມພັບ|ໂອຊະກາ|ຊູຄີມ/i],
  ["cookie",    /cookie|brownie|ຄຸກກີ້|ບ[ລຣ]?່?າວນ|madelei|ມາເດ|ລິ້ນແມວ|shortbread|^double$|ກົ້ນຫອຍ/i],
  ["bread",     /sweet potato|ມັນມ່ວງ/i],
  ["cake",      /cake|mousse|tiramisu|ທິຣາມິ|chiffon|velvet|muffin|ມັບຟິນ|ເຄັກ|ເຄັດ|ມູສ|ຫນ້ານີ້ມ|banana|ກ້ວຍ|ຂະຫນົມເຜືອກ/i],
  ["tart",      /tart|pie\b|ທາດ|ພາຍ|custard|ຄາດຕາດ|brulee/i],
  ["bread",     /bread|bun|toast|shokupan|roll|ປັງ|ເຂົ້າຈີ່|ກະທຽມ/i],
];
// ── Sales channels ──
// App menus are the same products at app prices, so the cashier picks the channel
// once and then sees only that channel's tabs. The header colour shows which
// price list is open.
const CHANNELS = [
  { id:"shop",  label:"🏠 ໜ້າຮ້ານ",   bar:"var(--bar,#1a1a2e)", on:"var(--hi,#f4d03f)" },
  { id:"panda", label:"🐼 Foodpanda", bar:"#831843", on:"#fbcfe8", cats:["food_panda","drink_foodpanda"] },
  { id:"eget",  label:"🛵 eGet",      bar:"#7c2d12", on:"#fed7aa", cats:["eget","drink_eget"] },
];
const channelOf = (cat) => CHANNELS.find(c => c.cats?.includes(cat)) || CHANNELS[0];
const MORE_CATS = ["sales", "office_price"];  // behind the "more" chip
const COUNTER_DRINKS = ["coffee", "matcha", "smoothie", "drinks"]; // one chip, split on the second row
const SPECIAL_ORDER_PRICE = 200000; // a single button this dear is a set or a one-off order
// Tabs whose prices differ from the counter price.
const PRICED_ELSEWHERE = ["sales", "office_price", "food_panda", "drink_foodpanda", "eget", "drink_eget"];
const menuGroup = (m) => {
  if (m.group && MENU_GROUPS.some(g => g.id === m.group)) return m.group;
  const text = `${m.name || ""} ${m.nameLao || ""}`.trim();
  const id = GROUP_RULES.find(([, re]) => re.test(text))?.[0] || "other";
  return id !== "shio" && Number(m.price) >= SPECIAL_ORDER_PRICE ? "special" : id;
};

// Sweetness levels — free, no additional charge
const SWEETNESS_LEVELS = [
  { id: "none",   lao: "ບໍ່ຫວານ",     en: "No Sugar",     emoji: "🚫" },
  { id: "less",   lao: "ຫວານໜ້ອຍ",   en: "Less Sweet",   emoji: "🍃" },
  { id: "normal", lao: "ຫວານປົກກະຕິ", en: "Normal",       emoji: "🥤" },
  { id: "extra",  lao: "ຫວານພິເສດ",  en: "Extra Sweet",  emoji: "🍯" },
];

const DEFAULT_ADDONS = [
  { id: "oat", name: "Oat Milk", nameLao: "ນົມໂອ໋ດ", price: 5000, group: "milk" },
  { id: "almond", name: "Almond Milk", nameLao: "ນົມອັນມັນ", price: 5000, group: "milk" },
  { id: "soy", name: "Soy Milk", nameLao: "ນົມຖົ່ວເຫຼືອງ", price: 5000, group: "milk" },
  { id: "lactose_free", name: "Lactose-Free Milk", nameLao: "ນົມບໍ່ມີນ້ຳຕານ", price: 5000, group: "milk" },
  { id: "extra_shot", name: "Extra Espresso Shot", nameLao: "ເພີ່ມ Shot", price: 5000, group: "extra" },
  { id: "vanilla", name: "Vanilla Syrup", nameLao: "ນ້ຳຕານວານີລາ", price: 3000, group: "syrup" },
  { id: "caramel", name: "Caramel Syrup", nameLao: "ນ້ຳຕານຄາຣາເມລ", price: 3000, group: "syrup" },
  { id: "hazelnut", name: "Hazelnut Syrup", nameLao: "ນ້ຳຕານ Hazelnut", price: 3000, group: "syrup" },
  { id: "whip", name: "Whipped Cream", nameLao: "ວິບຄຣີມ", price: 3000, group: "topping" },
];

const ADDON_GROUPS = {
  milk: "🥛 ປ່ຽນນົມ / Milk",
  extra: "☕ ເພີ່ມ / Extra",
  syrup: "🍯 ນ້ຳຕານ / Syrup",
  topping: "🍦 Topping",
};

const EXPENSE_CATS = {
  fixed: [
    { id: "rent", label: "🏠 ຄ່າເຊົ່າ" }, { id: "salary", label: "👥 ເງິນເດືອນ" },
    { id: "internet", label: "📡 ອິນເຕີເນັດ" }, { id: "insurance", label: "🛡️ ປະກັນໄພ" },
    { id: "loan", label: "🏦 ດອກເບ້ຍ/ເງິນກູ້" }, { id: "other_fixed", label: "📌 ຄົງທີ່ອື່ນໆ" },
  ],
  variable: [
    { id: "ingredients", label: "🌾 ວັດຖຸດິບ (COGS)" }, { id: "packaging", label: "📦 ບັນຈຸພັນ (COGS)" },
    { id: "electricity", label: "⚡ ຄ່າໄຟຟ້າ" }, { id: "water", label: "💧 ຄ່ານ້ຳ" },
    { id: "gas", label: "🔥 ຄ່າແກ໊ສ" }, { id: "marketing", label: "📢 ການຕະຫຼາດ" },
    { id: "delivery", label: "🛵 ຂົນສົ່ງ" }, { id: "supplies", label: "🧽 ຂອງໃຊ້" },
    { id: "maintenance", label: "🔧 ບຳລຸງຮັກສາ" }, { id: "staff_food", label: "🍱 ອາຫານພະນັກງານ" },
    { id: "other_var", label: "📌 ແປຜັນອື່ນໆ" },
  ],
};
const COGS_IDS = ["ingredients", "packaging"];

// ============================================================
// TILL CASH MOVEMENTS
// ------------------------------------------------------------
// Money that leaves the drawer for something other than a sale — ice bought
// mid-shift, a rider paid in cash, or a run to the bank. Without these the
// expected cash at ປິດກະ can only ever go up, so the count never matches.
//
// They are stored as rows in `expenses` (tagged paidFrom:"till" + shiftId)
// rather than in a table of their own: a spend genuinely IS an expense, and
// reusing the table means it inherits the existing sync, tombstones and backup.
//   spend — a real cost: reduces the till AND lands in the month's P&L.
//   drop  — cash moved to the bank or safe: reduces the till but is NOT a cost,
//           so it carries type "transfer", which every P&L total ignores.
const CASH_MOVES = [
  { id:"spend", type:"variable", icon:"💸", lao:"ຈ່າຍອອກ",  en:"Paid out",  tint:"#dc2626", cost:true },
  { id:"drop",  type:"transfer", icon:"🏦", lao:"ເກັບເງິນ", en:"Cash drop", tint:"#2563eb", cost:false },
];
const moveInfo = (id) => CASH_MOVES.find(m => m.id === id) || CASH_MOVES[0];
// A row is a till movement only if it was tagged as one — ordinary expenses
// (paid by transfer, entered in ບັນຊີ) must never affect a shift's cash.
const isTillMove = (e) => e.paidFrom === "till" && !e.deleted;
const tillMovesFor = (expenses, shiftId) =>
  !shiftId ? [] : (expenses||[]).filter(e => isTillMove(e) && e.shiftId === shiftId);
const moveKind = (e) => e.type === "transfer" ? "drop" : "spend";
const sumMoves = (moves, kind) =>
  moves.filter(m => moveKind(m) === kind).reduce((a,m) => a + (Number(m.amount)||0), 0);


// ── Backup export ─────────────────────────────────────────────────────
// The free plan has no daily backups, so the owner can take their own. Reads
// straight from localStorage, which is this device's source of truth and holds
// everything even when the cloud is unreachable.
const BACKUP_KEYS = ["sales","shifts","expenses","staff","attendance","recipes",
                     "menu","categories","addons","shopInfo","staffCfg","costCfg","feeCfg","parked","orders"];

function saveFile(filename, text, mime) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.style.display = "none";
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
    return true;
  } catch (e) { return false; }
}

const csvCell = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/** Everything, as one JSON file — the restore copy. */
function exportBackup() {
  const out = { app: "Pan Pan Bake POS", version: BUILD_VERSION, exportedAt: new Date().toISOString() };
  const counts = {};
  BACKUP_KEYS.forEach(k => { const v = stor.get(k, null); out[k] = v; if (Array.isArray(v)) counts[k] = v.length; });
  out._counts = counts;
  const name = `panpan-backup-${localDay(new Date())}.json`;
  const ok = saveFile(name, JSON.stringify(out, null, 2), "application/json");
  return { ok, name, counts };
}

// Most items carry an English name and a Lao one, but many were typed with the
// Lao name in the English field and nothing in the Lao field. Route by script so
// the English column never ships full of Lao text.
const LAO_RE = /[\u0E80-\u0EFF]/;
const splitNames = (it) => {
  const en = (it.name || "").trim(), lo = (it.nameLao || "").trim();
  return LAO_RE.test(en) ? { en: "", lo: lo || en } : { en, lo };
};

/** The price list, for printing shelf tags. One row per item, both names apart. */
function exportMenuCsv(menu, categories) {
  const order = categories.map(c => c.id);
  const label = {};
  categories.forEach(c => {
    const lab = (c.label || "").replace(/^[^\w\u0E80-\u0EFF]+/, "").trim();
    // office_price has label/labelEn the wrong way round, so pick whichever is Lao
    label[c.id] = LAO_RE.test(lab) ? lab : (LAO_RE.test(c.labelEn || "") ? c.labelEn : lab);
  });
  const rank = (c) => { const i = order.indexOf(c); return i < 0 ? 99 : i; };
  const rows = [...menu].sort((a, b) => {
    const d = rank(a.cat) - rank(b.cat); if (d) return d;
    const na = splitNames(a), nb = splitNames(b);
    return (na.en || na.lo).toLowerCase().localeCompare((nb.en || nb.lo).toLowerCase());
  }).map((it, i) => {
    const { en, lo } = splitNames(it);
    // Trailing blank column to tick off tags as they are replaced in the shop
    return [i + 1, label[it.cat] || it.cat, en, lo, it.price ?? "", ""].map(csvCell).join(",");
  });
  const head = ["#","ໝວດ / Category","ຊື່ອັງກິດ / English","ຊື່ລາວ / Lao","ລາຄາ / Price (₭)","ປ່ຽນປ້າຍແລ້ວ / Tag done"];
  const name = `panpan-menu-prices-${localDay(new Date())}.csv`;
  // BOM so Excel and Numbers both read the Lao text rather than mojibake
  const ok = saveFile(name, "\uFEFF" + [head.join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
  return { ok, name, rows: rows.length };
}

/** Sales and expenses as CSV, for a spreadsheet or the accountant. */
function exportSalesCsv() {
  const sales = (stor.get("sales", []) || []).filter(s => !s.deleted);
  const head = ["date","bill_id","cashier","payment","bank","fee_pct","fee","payout","voided","items","qty","discount","total","net","delivery_cost","delivery_paid"];
  const rows = sales.map(s => {
    const qty = (s.items||[]).reduce((a,i)=>a+(Number(i.qty)||0),0);
    const gross = (s.items||[]).reduce((a,i)=>a+itemPrice(i)*(Number(i.qty)||0),0);
    return [ s.date, s.id, s.cashier, s.payment, s.bank||"", s.feePct??"",
             s.feePct ? orderFee(s) : "", s.feePct ? orderPayout(s) : "",
             s.voided ? "VOID" : "",
             (s.items||[]).map(i=>`${i.name} x${i.qty}`).join("; "),
             qty, s.discount||0, gross, gross-(s.discount||0), dlvFee(s)||"", s.deliveryPaid||"" ].map(csvCell).join(",");
  });
  const name = `panpan-sales-${localDay(new Date())}.csv`;
  // BOM so Excel opens Lao text correctly
  const ok = saveFile(name, "\uFEFF" + [head.join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
  return { ok, name, rows: rows.length };
}

// ── Recipe costing (owner) ────────────────────────────────────────────
// Standard food-costing model, kept deliberately separate from sales/menu data.
//
//   per ingredient   unitCost = buyPrice ÷ buyQty        (₭ per g / ml / piece)
//                    lineCost = unitCost × useQty
//   batch            batchCost = Σ lineCost
//   per piece        base = batchCost ÷ yield
//   waste            cogs = base × (1 + waste%)          ← true food cost per piece
//
// Fixed cost and profit are percentages OF THE SELLING PRICE (that is how rent,
// wages and utilities actually behave against revenue, and it matches the P&L),
// so the price that covers everything is:
//
//   price = cogs ÷ (1 − fixed% − profit%)
//
// Against a price that is already set, the same figures run the other way:
//   foodCost% = cogs ÷ price, fixedShare = price × fixed%, profit = the remainder.
const UNITS = ["g","kg","ml","L","pcs"];
const COST_CFG_DEFAULT = { fixedPct: 30, profitPct: 20, roundTo: 1000 };

function calcRecipe(recipe, cfg) {
  const fixedPct  = Math.max(0, Number(cfg?.fixedPct)  || 0);
  const profitPct = Math.max(0, Number(cfg?.profitPct) || 0);
  const roundTo   = Math.max(1, Number(cfg?.roundTo)   || 1);
  const lines = (recipe.ingredients || []).map(g => {
    const buyQty   = Number(g.buyQty)   || 0;
    const buyPrice = Number(g.buyPrice) || 0;
    const useQty   = Number(g.useQty)   || 0;
    const unitCost = buyQty > 0 ? buyPrice / buyQty : 0;
    return { ...g, unitCost, lineCost: unitCost * useQty };
  });
  const batchCost = lines.reduce((s, l) => s + l.lineCost, 0);
  const yieldQty  = Math.max(1, Number(recipe.yieldQty) || 1);
  const wastePct  = Math.max(0, Number(recipe.wastePct) || 0);
  const base      = batchCost / yieldQty;
  const cogs      = base * (1 + wastePct / 100);

  // A price can only be derived while fixed% + profit% leaves something over.
  const room  = 1 - (fixedPct + profitPct) / 100;
  const canPrice = room > 0.01;
  const rawPrice = canPrice ? cogs / room : 0;
  const suggested = canPrice ? Math.ceil(rawPrice / roundTo) * roundTo : 0;

  // Check panel against whatever price is actually charged.
  const price = Number(recipe.price) || 0;
  const foodCostPct = price > 0 ? (cogs / price) * 100 : 0;
  const fixedShare  = price * (fixedPct / 100);
  const profitAmt   = price - cogs - fixedShare;
  const profitPctAct= price > 0 ? (profitAmt / price) * 100 : 0;

  return { lines, batchCost, yieldQty, wastePct, base, cogs, canPrice, rawPrice, suggested,
           price, foodCostPct, fixedShare, profitAmt, profitPctAct, fixedPct, profitPct };
}

// ── Hidden amounts (manager view) ─────────────────────────────────────
// Money figures are replaced with dots until the owner PIN is entered. This is
// a privacy screen for over-the-shoulder viewing, not encryption — the numbers
// are still computed, just not drawn.
const MASK = "••••••";
const maskKip = (masked, v) => masked ? MASK : formatKip(v);
function EyeToggle({ masked, onToggle }) {
  if (onToggle === undefined) return null;
  return (
    <button onClick={onToggle} title={masked ? "ຕ້ອງໃສ່ລະຫັດເຈົ້າຂອງ / owner PIN required" : "ເຊື່ອງຕົວເລກ / hide amounts"}
      style={{ padding:"7px 12px",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",fontSize:12,fontWeight:700,whiteSpace:"nowrap",
        border:masked?"1px solid #fde68a":"1px solid var(--line,#e5e7eb)", background:masked?"#fffbeb":"var(--card,#fff)", color:masked?"#b45309":"var(--ink2,#374151)" }}>
      {masked ? "🙈 ເບິ່ງຕົວເລກ / Show" : "👁️ ເຊື່ອງ / Hide"}
    </button>
  );
}

// ── Staff & attendance ────────────────────────────────────────────────
// Attendance is stored as EXCEPTIONS ONLY: a day with no row means the person
// worked. With 8+ staff that's a few taps a month instead of ~240 entries.
// `pay` is the fraction of a day's wage earned; `deducts` drives the wage math.
// `pay` is the fraction of a day's wage kept. A scheduled day off keeps full pay:
// the month's paid days (workDays, default 26) already excludes rest days, so a
// day off is recorded for the roster without ever touching the wage.
const ATT_STATUS = [
  { id: "dayoff",     label: "🏖️ ມື້ພັກ",   en: "Day off",    short: "OFF", pay: 1,   color: "#0d9488" },
  { id: "leave_paid", label: "🌴 ພັກຮ້ອນ",  en: "Paid leave", short: "AL",  pay: 1,   color: "var(--cyan,#0891b2)" },
  { id: "sick",       label: "🤒 ພັກປ່ວຍ",  en: "Sick leave", short: "SL",  pay: 1,   color: "var(--price,#7c3aed)" },
  { id: "half",       label: "🌗 ເຄິ່ງວັນ", en: "Half day",   short: "½",   pay: 0.5, color: "var(--amber,#d97706)" },
  { id: "absent",     label: "❌ ຂາດງານ",   en: "Absent",     short: "A",   pay: 0,   color: "var(--bad,#dc2626)" },
  { id: "late",       label: "⏰ ມາຊ້າ",    en: "Late",       short: "L",   pay: 1,   color: "#65a30d" },
  // Overtime: the person DID work (often a Sunday or holiday), so nothing is
  // deducted. The extra pay is typed in by hand — hours are recorded for the
  // record, otAmount is what actually gets added to the wage.
  { id: "ot",         label: "⏱️ ໂອທີ",     en: "Overtime",   short: "OT",  pay: 1,   color: "#2563eb", ot: true },
];
const DOW = ["S","M","T","W","T","F","S"];   // calendar header letters
// A day with a logged start and finish but nothing extra to pay. Never offered as a
// button: ShiftLog sets it, and an older copy of the app simply reads it as present.
const ATT_WORK = { id: "work", label: "✅ ມາເຮັດວຽກ", en: "Present", short: "✓", pay: 1, color: "#16a34a" };
const attInfo = (id) => id === "work" ? ATT_WORK : (ATT_STATUS.find(s => s.id === id) || null);
const PAY_TYPES = [
  { id: "monthly", label: "ເງິນເດືອນ / Monthly" },
  { id: "daily",   label: "ລາຍວັນ / Daily" },
  { id: "hourly",  label: "ລາຍຊົ່ວໂມງ / Hourly" },
];
const STAFF_CFG_DEFAULT = { workDays: 26 }; // paid days in a standard month
// People paid by the clock. staffCfg.shifts[staffId] = { start, end, otRate, offTimes }:
// the agreed hours, the pay for one hour beyond them, and how many days' pay a worked
// day off is worth. Somebody without an entry here is recorded by exceptions only.
const SHIFT_BLANK = { start:"17:00", end:"20:30", otRate:"", offTimes:2 };
/** Minutes from a to b ("HH:MM"); a finish before the start means after midnight. */
const shiftMins = (a, b) => {
  const at = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m ? Number(m[1])*60 + Number(m[2]) : null; };
  const x = at(a), y = at(b);
  return x === null || y === null || x === y ? 0 : (y - x + 1440) % 1440;
};
const hoursText = (mins) => { const m = Math.round(mins); return `${Math.floor(m/60)}h${m%60 ? String(m%60).padStart(2,"0") : ""}`; };
/** One logged day: minutes worked, minutes beyond the agreed hours, and the money they
 *  add to the wage. Hourly staff earn the plain rate for every minute instead. */
function shiftPay(person, shift, workDays, dayOff, timeIn, timeOut) {
  const mins = shiftMins(timeIn, timeOut), std = shiftMins(shift.start, shift.end);
  if (person.payType === "hourly") return { mins, std, otMins:0, otPay:0, offPay:0, extra:0, pay:Math.round(mins/60*(Number(person.rate)||0)) };
  const otMins = mins && std ? Math.max(0, mins - std) : 0;
  const dayRate = person.payType === "daily" ? Number(person.rate)||0 : (Number(person.rate)||0)/Math.max(1, Number(workDays)||STAFF_CFG_DEFAULT.workDays);
  const otPay = Math.round(otMins/60*(Number(shift.otRate)||0)), offPay = dayOff && mins ? Math.round(dayRate*(Number(shift.offTimes)||0)) : 0;
  return { mins, std, otMins, otPay, offPay, extra:otPay+offPay };
}

// ============================================================
// PAYMENT METHODS — single source of truth
// ------------------------------------------------------------
// Every screen that shows, filters, totals or prints a payment reads this list,
// so a method added here appears in POS, receipts, the shift close, history and
// the reports without those screens needing to know it exists.
//   toTill — the money physically lands in the drawer, so it counts towards the
//            expected cash at closing. Only cash does.
//   bank   — the cashier records which account received it (eases shift checking).
//   fee    — a delivery platform keeps a commission and settles with the shop later.
//   free   — no money changes hands (FOC); excluded from revenue everywhere.
const PAYMENTS = [
  { id:"cash",      icon:"💵", lao:"ສົດ",  full:"ເງິນສົດ",      en:"Cash",      tint:"#16a34a", bg:"#dcfce7", toTill:true },
  { id:"qr",        icon:"📲", lao:"QR",    full:"QR Code",   en:"QR",        tint:"#7c3aed", bg:"#ede9fe" },
  { id:"transfer",  icon:"🏦", lao:"ໂອນ",  full:"ໂອນ",      en:"Transfer",  tint:"#2563eb", bg:"#dbeafe", bank:true },
  { id:"foodpanda", icon:"🐼", lao:"Panda", full:"foodpanda", en:"foodpanda", tint:"#db2777", bg:"#fce7f3", fee:true },
  { id:"eget",      icon:"🛵", lao:"eGet",  full:"eGet",      en:"eGet",      tint:"#ea580c", bg:"#ffedd5", fee:true },
  { id:"foc",       icon:"🎁", lao:"FOC",   full:"FOC",       en:"FOC",       tint:"#16a34a", bg:"#dcfce7", free:true },
];
const payInfo = (id) => PAYMENTS.find(p => p.id === id) || PAYMENTS[0];
// Checkout shows the methods in order of use: most bills are transfers.
const PAY_ORDER = ["transfer", "cash", "qr", "foodpanda", "eget", "foc"];
// What checkout starts on until the cashier picks a method. App menus carry app
// prices, so an order rung up from one defaults to that app, not to a transfer.
const APP_PAY = { food_panda:"foodpanda", drink_foodpanda:"foodpanda", eget:"eget", drink_eget:"eget" };
const appPayOf = (cart) => cart.map(i => APP_PAY[i.cat]).find(Boolean);
const suggestPay = (cart) => appPayOf(cart) || "transfer";
// Only the methods that fit the order: an app order is settled by that app, a shop
// order never is. FOC fits both. "qr" is kept for old bills only: a customer who
// scans pays into a bank account, so it is rung up as a transfer to that bank.
const payOptions = (cart) => { const app = appPayOf(cart); return PAY_ORDER.map(payInfo).filter(p => p.free || (app ? p.id === app : !p.fee && p.id !== "qr")); };
// One-tap cash amounts: the next round sums a customer is likely to hand over.
const cashChoices = (total) => total <= 0 ? [] :
  [...new Set([50000, 100000, 200000].map(n => Math.ceil(total / n) * n))].filter(v => v > total);
const BANKS = ["BCEL", "LDB"];

// Commission each platform keeps, in %. Owner-editable in Admin and cloud-synced
// like every other setting. The rate in force is copied onto the sale at checkout,
// so changing it later never rewrites the history of past orders.
const FEE_CFG_DEFAULT = { foodpanda: 20, eget: 20 };
// What the platform keeps on one order, and what the shop will actually be paid.
// feePct is the sale's own stored rate — null on everything that isn't delivery.
const orderFee = (o) => Math.round(((o.total||0) - (o.discount||0)) * (Number(o.feePct)||0) / 100);
const orderPayout = (o) => ((o.total||0) - (o.discount||0)) - orderFee(o);

// Delivery cost on a shop bill. It belongs to the driver, so it is kept beside the sale
// and never inside total: sales, profit and reports do not see it.
//   deliveryPaid — "driver": the customer pays the driver; the bill only mentions it.
//                  "till" / "bank": the customer pays it to the shop with the bill, and
//                  the shop hands it on, in cash from the drawer or by transfer.
const dlvFee = (o) => o.deliveryPaid ? Number(o.deliveryFee) || 0 : 0;
const dlvShop = (o) => o.deliveryPaid === "driver" ? 0 : dlvFee(o);
const billDue = (o) => (o.total||0) - (o.discount||0) + dlvShop(o); // what the customer pays the shop
const NO_DLV = { on:false, fee:"", to:"", via:"till" };
// What that money did to one shift. `till` is the change in the drawer: a fee that came in
// by transfer but was handed to the driver in cash leaves the drawer short by that much.
const dlvSums = (sales) => {
  const d = { fee:0, cash:0, banks:{}, outTill:0, outBank:0 };
  sales.forEach(o => { const f = dlvShop(o); if (!f || o.voided) return; d.fee += f;
    if (o.payment === "cash") d.cash += f; else { const b = o.bank || payInfo(o.payment).full; d.banks[b] = (d.banks[b]||0) + f; }
    if (o.deliveryPaid === "till") d.outTill += f; else d.outBank += f; });
  return { ...d, till:d.cash - d.outTill };
};
function DeliveryLines({ d, fmt }) {
  if (!d.fee) return null;
  const line = (k, v, sign) => v > 0 && <div key={k} style={{ display:"flex",justifyContent:"space-between",gap:8,marginBottom:2 }}><span>{k}</span><span style={{ whiteSpace:"nowrap" }}>{sign}{fmt(v)}</span></div>;
  return (
    <div data-dlv="shift" style={{ margin:"6px 0",padding:"7px 9px",background:"var(--soft,#f3f4f6)",borderRadius:"calc(6px * var(--r,1))",fontSize:12,color:"var(--ink2,#374151)" }}>
      <div style={{ fontWeight:700,marginBottom:3 }}>🛵 ຄ່າຈັດສົ່ງ (ບໍ່ແມ່ນຍອດຂາຍ)</div>
      {Object.entries(d.banks).map(([b,v]) => line(`ລູກຄ້າໂອນມານຳບິນ · ${b}`, v, "+"))}
      {line("ລູກຄ້າຈ່າຍເງິນສົດ", d.cash, "+")}
      {line("ໃຫ້ຄົນສົ່ງ · ເງິນສົດຈາກກະ", d.outTill, "−")}
      {line("ໃຫ້ຄົນສົ່ງ · ໂອນ", d.outBank, "−")}
    </div>
  );
}

/** Wage for one person in one month. Returns the breakdown the UI shows and the
 *  final amount. Exceptions are the only attendance rows that exist, so a person
 *  with none is simply paid in full. */
function calcWage(person, entries, workDays, shift) {
  const wd = Math.max(1, Number(workDays) || STAFF_CFG_DEFAULT.workDays);
  const rate = Number(person.rate) || 0;
  // Days of pay LOST to exceptions (paid leave/sick/late lose nothing).
  let lost = 0, ot = 0, otHours = 0;
  const counts = {};
  entries.forEach(e => {
    const st = attInfo(e.status);
    if (!st) return;
    if (e.status !== "work") counts[e.status] = (counts[e.status] || 0) + 1;
    lost += (1 - st.pay);
    // Overtime pay is entered by hand and simply added on top of the wage.
    ot += Number(e.otAmount) || 0;
    otHours += Number(e.otHours) || 0;
  });
  if (person.payType === "daily") {
    const paidDays = Math.max(0, wd - lost);
    return { counts, lost, ot, otHours, paidDays, gross: rate * wd, deduction: rate * lost, amount: Math.round(rate * paidDays + ot) };
  }
  if (person.payType === "hourly" && shift) {
    // Only the logged time is paid: no fixed days, so nothing to deduct either.
    const mins = entries.reduce((m, e) => m + shiftMins(e.timeIn, e.timeOut), 0);
    const amount = Math.round(mins/60*rate);
    return { counts, lost:0, ot:0, otHours:0, paidDays:entries.filter(e => e.timeIn && e.timeOut).length, hours:mins/60, gross:amount, deduction:0, amount };
  }
  if (person.payType === "hourly") {
    const dh = Number(person.dailyHours) || 8;
    const paidDays = Math.max(0, wd - lost);
    // An entry may carry an explicit hours override for that day.
    const override = entries.reduce((s, e) => s + (e.hours != null ? Number(e.hours) : 0), 0);
    const hours = paidDays * dh + override;
    return { counts, lost, ot, otHours, paidDays, hours, gross: rate * wd * dh, deduction: rate * lost * dh, amount: Math.round(rate * hours + ot) };
  }
  // monthly: deduct one day's share (salary ÷ workDays) per unpaid day
  const perDay = rate / wd;
  const deduction = perDay * lost;
  return { counts, lost, ot, otHours, paidDays: Math.max(0, wd - lost), gross: rate, deduction, amount: Math.max(0, Math.round(rate - deduction)) + Math.round(ot) };
}

const INITIAL_MENU = [
  { id: 1, cat: "bakery", name: "Croissant", nameLao: "ຄວາຊ໊ອງ", price: 15000, emoji: "🥐", popular: true },
  { id: 2, cat: "bakery", name: "Pain au Chocolat", nameLao: "ເຂົ້າໜົມຊ໊ອກໂກແລດ", price: 18000, emoji: "🍫" },
  { id: 3, cat: "bakery", name: "Cinnamon Roll", nameLao: "ໂຣນສິນນາມອນ", price: 20000, emoji: "🌀", popular: true },
  { id: 4, cat: "bakery", name: "Banana Bread", nameLao: "ເຂົ້າໜົມໝາກກ້ວຍ", price: 18000, emoji: "🍌" },
  { id: 5, cat: "bakery", name: "Blueberry Muffin", nameLao: "ມັຟຟິນໝາກໄມ້", price: 15000, emoji: "🫐" },
  { id: 6, cat: "bakery", name: "Chocolate Cake", nameLao: "ເຄັກຊ໊ອກໂກແລດ", price: 25000, emoji: "🎂", popular: true },
  { id: 7, cat: "bakery", name: "Cheesecake", nameLao: "ຊີດເຄັກ", price: 28000, emoji: "🍰" },
  { id: 8, cat: "bakery", name: "Strawberry Tart", nameLao: "ທາດໝາກສະຕໍ", price: 22000, emoji: "🍓" },
  { id: 9, cat: "bakery", name: "Almond Croissant", nameLao: "ຄວາຊ໊ອງໝາກຖົ່ວ", price: 20000, emoji: "🌾" },
  { id: 10, cat: "bakery", name: "Sourdough Loaf", nameLao: "Sourdough", price: 45000, emoji: "🍞" },
  { id: 11, cat: "bakery", name: "Baguette", nameLao: "ເຂົ້າໜົມຝຣັ່ງ", price: 15000, emoji: "🥖" },
  { id: 12, cat: "bakery", name: "Danish Pastry", nameLao: "Danish", price: 18000, emoji: "🥮" },
  { id: 13, cat: "bakery", name: "Carrot Cake", nameLao: "ເຄັກໝາກແຄລອດ", price: 25000, emoji: "🥕" },
  { id: 14, cat: "bakery", name: "Brownie", nameLao: "ບຣາວນີ", price: 15000, emoji: "🟫", popular: true },
  { id: 15, cat: "bakery", name: "Cookie", nameLao: "ຄຸກກີ", price: 10000, emoji: "🍪" },
  { id: 16, cat: "bakery", name: "Macaron (2pcs)", nameLao: "ມາກາຣ໊ອງ", price: 20000, emoji: "🎨" },
  { id: 17, cat: "bakery", name: "Eclair", nameLao: "ເອັກແລ", price: 18000, emoji: "🍮" },
  { id: 18, cat: "bakery", name: "Red Velvet", nameLao: "ເຄັກແດງ", price: 28000, emoji: "❤️" },
  { id: 19, cat: "bakery", name: "Pineapple Danish", nameLao: "Danish ໝາກນັດ", price: 18000, emoji: "🍍" },
  { id: 20, cat: "bakery", name: "Lemon Tart", nameLao: "ທາດໝາກນາວ", price: 22000, emoji: "🍋" },
  { id: 21, cat: "bakery", name: "Apple Turnover", nameLao: "ໝາກແອັບ Turnover", price: 20000, emoji: "🍎" },
  { id: 22, cat: "bakery", name: "Morning Bun", nameLao: "ເຂົ້າໜົມເຊົ້າ", price: 15000, emoji: "☀️" },
  { id: 23, cat: "bakery", name: "Sesame Roll", nameLao: "ໂຣນໜ້າງາ", price: 12000, emoji: "⚪" },
  { id: 24, cat: "bakery", name: "Honey Toast", nameLao: "ໂທສນ້ຳເຜິ້ງ", price: 20000, emoji: "🍯" },
  { id: 25, cat: "bakery", name: "Cream Horn", nameLao: "ໂຄນຄີມ", price: 15000, emoji: "🍦" },
  { id: 30, cat: "coffee", name: "Espresso", nameLao: "ກາເຟເຂັ້ມ", price: 20000, emoji: "☕", popular: true },
  { id: 31, cat: "coffee", name: "Americano (Hot)", nameLao: "ອາເມຣິກາໂນ ຮ້ອນ", price: 22000, emoji: "☕" },
  { id: 32, cat: "coffee", name: "Americano (Iced)", nameLao: "ອາເມຣິກາໂນ ເຢັນ", price: 25000, emoji: "🧊", popular: true },
  { id: 33, cat: "coffee", name: "Latte (Hot)", nameLao: "ລາເຕ້ ຮ້ອນ", price: 28000, emoji: "☕" },
  { id: 34, cat: "coffee", name: "Latte (Iced)", nameLao: "ລາເຕ້ ເຢັນ", price: 30000, emoji: "🧊", popular: true },
  { id: 35, cat: "coffee", name: "Cappuccino", nameLao: "ຄາປູຊີໂນ", price: 28000, emoji: "☕" },
  { id: 36, cat: "coffee", name: "Flat White", nameLao: "Flat White", price: 28000, emoji: "☕" },
  { id: 37, cat: "coffee", name: "Mocha (Hot)", nameLao: "ໂມກ້າ ຮ້ອນ", price: 30000, emoji: "☕" },
  { id: 38, cat: "coffee", name: "Mocha (Iced)", nameLao: "ໂມກ້າ ເຢັນ", price: 32000, emoji: "🧊" },
  { id: 39, cat: "coffee", name: "Caramel Latte (Iced)", nameLao: "ລາເຕ້ຄາຣາເມລ", price: 35000, emoji: "🧊", popular: true },
  { id: 40, cat: "coffee", name: "Brown Sugar Oat Latte", nameLao: "ລາເຕ້ໂອ໋ດ", price: 35000, emoji: "🥛" },
  { id: 50, cat: "matcha", name: "Matcha Latte (Hot)", nameLao: "ມັດຊາ ຮ້ອນ", price: 32000, emoji: "🍵", popular: true },
  { id: 51, cat: "matcha", name: "Matcha Latte (Iced)", nameLao: "ມັດຊາ ເຢັນ", price: 35000, emoji: "🍵", popular: true },
  { id: 52, cat: "matcha", name: "Matcha Americano", nameLao: "ມັດຊາ ອາເມຣິກາໂນ", price: 30000, emoji: "🍵" },
  { id: 53, cat: "matcha", name: "Dirty Matcha", nameLao: "Dirty Matcha", price: 38000, emoji: "🍵" },
  { id: 54, cat: "matcha", name: "Matcha Smoothie", nameLao: "ມັດຊາ ສະມູດທີ", price: 40000, emoji: "🍵" },
  { id: 60, cat: "smoothie", name: "Mango Smoothie", nameLao: "ສະມູດທີໝາກມ່ວງ", price: 35000, emoji: "🥭", popular: true },
  { id: 61, cat: "smoothie", name: "Strawberry Smoothie", nameLao: "ສະມູດທີໝາກສະຕໍ", price: 35000, emoji: "🍓" },
  { id: 62, cat: "smoothie", name: "Banana Smoothie", nameLao: "ສະມູດທີໝາກກ້ວຍ", price: 32000, emoji: "🍌" },
  { id: 63, cat: "smoothie", name: "Mixed Fruit", nameLao: "ສະມູດທີຫຼາຍໝາກ", price: 38000, emoji: "🍇" },
  { id: 64, cat: "smoothie", name: "Watermelon Smoothie", nameLao: "ສະມູດທີໝາກໂມ", price: 35000, emoji: "🍉" },
  { id: 65, cat: "smoothie", name: "Pineapple Smoothie", nameLao: "ສະມູດທີໝາກນັດ", price: 35000, emoji: "🍍" },
  { id: 70, cat: "drinks", name: "Water 600ml", nameLao: "ນ້ຳດື່ມ", price: 5000, emoji: "💧" },
  { id: 71, cat: "drinks", name: "Orange Juice (Can)", nameLao: "ນ້ຳໝາກກ້ຽງ", price: 12000, emoji: "🍊" },
  { id: 72, cat: "drinks", name: "Apple Juice (Can)", nameLao: "ນ້ຳໝາກແອັບ", price: 12000, emoji: "🍎" },
  { id: 73, cat: "drinks", name: "Sparkling Water", nameLao: "ນ້ຳອັດລົມ", price: 10000, emoji: "✨" },
  { id: 74, cat: "drinks", name: "Lemon Soda", nameLao: "ໂຊດາໝາກນາວ", price: 20000, emoji: "🍋" },
];

const formatKip = (n) => new Intl.NumberFormat("lo-LA").format(Math.round(n)) + " ₭";
const genId = () => Math.random().toString(36).substr(2, 9);
const fmtDate = (d) => { const x = new Date(d); return `${String(x.getDate()).padStart(2,"0")}/${String(x.getMonth()+1).padStart(2,"0")}/${x.getFullYear()}`; };
const fmtTime = (d) => { const x = new Date(d); return `${String(x.getHours()).padStart(2,"0")}:${String(x.getMinutes()).padStart(2,"0")}`; };
const fmtDT = (d) => `${fmtDate(d)} ${fmtTime(d)}`;

// Calculate price including add-ons
const itemPrice = (item) => item.price + (item.addons || []).reduce((s, a) => s + a.price, 0);
// Unique key for cart line (item id + addon ids + sweetness)
// What the new-sale notification says. The total leads the title because a locked
// phone shows only the first few lines. Lines and names are capped: a push over
// ~4 KB is rejected outright, and Lao text takes 3 bytes a letter.
const NOTICE_LINES = 8;
const saleNotice = (o) => {
  const num = (n) => new Intl.NumberFormat("lo-LA").format(Math.round(n));
  const net = Math.max(0, o.items.reduce((a, it) => a + itemPrice(it) * it.qty, 0) - (o.discount || 0));
  const pay = payInfo(o.payment);
  const paid = formatKip(pay.free ? 0 : net); // a free bill still lists its items, but nobody paid
  const lines = o.items.slice(0, NOTICE_LINES).map(it => {
    const name = String(it.name || it.nameLao || "").trim();
    const p = itemPrice(it);
    return `${name.length > 40 ? name.slice(0, 39) + "…" : name}: ${num(p)} × ${it.qty}${it.qty > 1 ? ` = ${num(p * it.qty)}` : ""}`;
  });
  if (o.items.length > NOTICE_LINES) lines.push(`+ ອີກ ${o.items.length - NOTICE_LINES} ລາຍການ`);
  if (o.discount > 0) lines.push(`ສ່ວນຫຼຸດ: -${num(o.discount)}`);
  if (dlvFee(o) > 0) lines.push(`🛵 ຄ່າຈັດສົ່ງ: ${num(dlvFee(o))} (${dlvShop(o) ? "ຈ່າຍກັບຮ້ານ" : "ຈ່າຍກັບຄົນສົ່ງ"})`);
  lines.push(`ລວມ: ${paid}${pay.free ? ` (ຟຣີ, ມູນຄ່າ ${num(net)})` : ""}${o.cashier ? ` · ${o.cashier}` : ""}`);
  return { title: `🔔 ຂາຍໃໝ່ ${paid} · ${pay.icon} ${pay.lao}`, body: lines.join("\n") };
};
const cartKey = (item) => `${item.id}:${(item.addons || []).map(a => a.id).sort().join(",")}:${item.sweetness || ""}`;
// Lao label for a sweetness level id (empty string if none/normal-unset)
const sweetLabel = (id) => { const s = SWEETNESS_LEVELS.find(x => x.id === id); return s ? `${s.emoji} ${s.lao}` : ""; };

// Set when a write fails so the UI can say so. Without this the app showed rows
// that had only ever reached React state -- they looked synced, then vanished on
// the next reload, which reads from localStorage.
let storFull = false;
const storIsFull = () => storFull;
const stor = {
  get: (k, def) => { try { const v = localStorage.getItem("ppb_" + k); return v ? JSON.parse(v) : def; } catch { return def; } },
  // Returns false when the write failed (almost always a full localStorage quota).
  // Callers that must not lose data (menu edits) check this and warn the user —
  // silently swallowing the error is what used to make price edits vanish on reload.
  set: (k, v) => { try { localStorage.setItem("ppb_" + k, JSON.stringify(v)); return true; } catch { storFull = true; return false; } },
};

// Shrink a picked image before we ever store it. Phone photos arrive as ~1MB+ files
// (≈1.3MB once base64-encoded); a menu full of those overflowed localStorage — the
// write failed silently and the edit was lost — and made the synced menu blob so big
// that uploads timed out and every device re-downloaded megabytes on each poll.
// 560px covers the largest menu tile at 2x retina and still lands around 35kB.
function shrinkImage(dataUrl, maxW = 560, quality = 0.75) {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxW / img.width);
          const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
          const c = document.createElement("canvas");
          c.width = w; c.height = h;
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); // JPEG has no alpha
          ctx.drawImage(img, 0, 0, w, h);
          const out = c.toDataURL("image/jpeg", quality);
          resolve(out.length < dataUrl.length ? out : dataUrl); // keep whichever is smaller
        } catch { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch { resolve(dataUrl); }
  });
}

// Stable per-device id (for push subscriptions — so a device isn't pushed its own sale).
// Names a push subscription so duplicates are diagnosable. Safari and the
// home-screen app on the same phone are separate installs with separate
// subscriptions — this makes that visible instead of two anonymous rows.
function deviceLabel() {
  try {
    const standalone = window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone;
    return `${navigator.platform || "?"} ${standalone ? "(app)" : "(browser)"}`;
  } catch { return "?"; }
}

function getDeviceId() {
  let id = stor.get("deviceId", null);
  if (!id) { id = "dev-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); stor.set("deviceId", id); }
  return id;
}

// Pleasant two-note "cha-ching" chime on a completed sale (Web Audio — no file to
// bundle/host). Called from a button tap, which satisfies mobile autoplay rules.
// Toggle via stor "soundOn" (default on). Never throws.
let _saleAudioCtx = null;
function playSaleSound() {
  try {
    if (!stor.get("soundOn", true)) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    _saleAudioCtx = _saleAudioCtx || new AC();
    const ctx = _saleAudioCtx;
    if (ctx.state === "suspended") ctx.resume();
    const t0 = ctx.currentTime;
    [[988, 0], [1319, 0.11]].forEach(([freq, t]) => { // B5 → E6, bell-like
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0 + t);
      gain.gain.exponentialRampToValueAtTime(0.35, t0 + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + t + 0.4);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t0 + t); osc.stop(t0 + t + 0.45);
    });
  } catch (e) {}
}

// ============================================================
// PRINT RECEIPT
// ============================================================
// Printer configuration (saved in Admin → Printer). Defaults to 58mm thermal
// via the Android print dialog, which the RawBT print service handles for
// Bluetooth Xprinters while still rendering Lao text correctly (rasterized).
// printWidth = the FIXED pixel width the receipt is rendered at while printing.
// The Android/RawBT print path maps roughly a ~360px-wide page to the full paper
// (the on-screen receipt popup, capped at 360px, prints edge-to-edge), so a wider
// receipt gets clipped. Give it a fixed width instead and tune per printer with
// Test Print: lower = narrower (more margin), higher = wider (too high clips).
const PRINTER_DEFAULT = { paperWidth: "80", mode: "dialog", printWidth: 384 };
const PRINT_WIDTH_MIN = 320, PRINT_WIDTH_MAX = 560, PRINT_WIDTH_STEP = 16;

// Build a monospace plain-text receipt for RawBT "direct" mode (instant, no
// dialog). Uses Latin labels because thermal printer fonts usually lack Lao
// glyphs; item names are still printed as entered.
function receiptText(order, shopInfo) {
  const cfg = stor.get("printerConfig", PRINTER_DEFAULT);
  const cols = cfg.paperWidth === "80" ? 48 : 32; // 80mm thermal = 48 cols (Font A), 58mm = 32
  const sep = "-".repeat(cols);
  const center = (s = "") => { s = String(s); if (s.length >= cols) return s.slice(0, cols); return " ".repeat(Math.floor((cols - s.length) / 2)) + s; };
  const lr = (l = "", r = "") => { l = String(l); r = String(r); const sp = cols - l.length - r.length; return sp > 0 ? l + " ".repeat(sp) + r : (l + " " + r); };
  const net = billDue(order);
  const isFOC = !!payInfo(order.payment).free;
  // Latin label for the thermal font, with the bank appended so a transfer bill
  // can be matched against the right statement later.
  const payLabel = payInfo(order.payment).en + (order.bank ? ` (${order.bank})` : "");
  const dbl = "=".repeat(cols);
  // Direct-mode amounts use a plain ASCII "LAK" — the thermal printer's built-in
  // font has no ₭ (U+20AD) glyph, so formatKip's symbol would print as garbage.
  const kip = (n) => new Intl.NumberFormat("lo-LA").format(Math.round(n)) + " LAK";
  let t = "";
  // NOTE: shop name is intentionally NOT printed in RawBT direct mode (per shop
  // request — the printer can't render the Lao name anyway). Header is bill only.
  t += "Bill #" + order.id.toUpperCase() + "\n";
  t += fmtDT(order.date) + "\n";
  if (order.cashier) t += "By: " + order.cashier + "\n";
  t += "Pay: " + payLabel + "\n";
  if (order.voidReason) t += center("*** VOID ***") + "\n";
  if (isFOC) t += center("*** FOC / FREE ***") + "\n";
  t += sep + "\n";
  // Header maps to the real layout: left = item/details, right = amount.
  t += lr("Item", "Amount") + "\n";
  t += sep + "\n";
  order.items.forEach(it => {
    const up = itemPrice(it);
    t += `${it.name}`.slice(0, cols) + "\n";
    if (it.sweetness) { const s = SWEETNESS_LEVELS.find(x => x.id === it.sweetness); if (s) t += "  " + s.en + "\n"; }
    (it.addons || []).forEach(a => { t += "  + " + a.name + " (" + kip(a.price) + ")\n"; });
    t += lr(`  ${kip(up)} x ${it.qty}`, kip(up * it.qty)) + "\n";
  });
  t += sep + "\n";
  t += lr("Subtotal", kip(order.total)) + "\n";
  if (order.discount > 0) t += lr("Discount", "-" + kip(order.discount)) + "\n";
  if (dlvShop(order) > 0) t += lr("Delivery", kip(dlvShop(order))) + "\n";
  // TOTAL boxed in double lines so the customer can tell it apart from subtotal
  t += dbl + "\n";
  t += lr("TOTAL", isFOC ? "FOC" : kip(net)) + "\n";
  t += dbl + "\n";
  if (order.payment === "cash" && order.received) {
    t += lr("Cash", kip(order.received)) + "\n";
    t += lr("Change", kip(order.received - net)) + "\n";
  }
  if (dlvFee(order) > dlvShop(order)) t += lr("Delivery (pay driver)", kip(dlvFee(order))) + "\n";
  // Remark prints as entered. NOTE: Lao text here will only render correctly in
  // image/dialog print mode — the printer's text font has no Lao glyphs.
  if (order.note) { t += sep + "\n" + "Remark:\n" + order.note + "\n"; }
  t += sep + "\n";
  // ASCII thank-you (the Lao footer can't render in direct text mode).
  t += center("Thank you!") + "\n";
  t += "\n\n\n";
  return t;
}

// The way back from a page being printed. Normally the print window closing brings the app
// back, but an iPhone may never say so: on iOS 27.0–27.2 a home-screen app opens no print
// window and sends no event at all (WebKit 327504), which left staff stuck on the slip.
// iPhone and iPad get a button, left off the paper by @media print. The tablet's print path
// ignores that rule and would print the button, so there a tap on the slip does the same.
const isAppleTouch = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function addPrintExit(root, back) {
  const born = Date.now();
  root.addEventListener("click", () => { if (Date.now() - born > 1500) back(); });
  if (!isAppleTouch()) return;
  const bar = document.createElement("div");
  bar.id = "ppb-print-bar";
  bar.setAttribute("style", "position:sticky;top:0;z-index:10;box-sizing:border-box;max-width:calc(100vw - 24px);padding:calc(8px + env(safe-area-inset-top, 0px)) 0 12px;margin-bottom:12px;background:#fff;border-bottom:1px solid #d1d5db;text-align:center;font-family:'Noto Sans Lao',sans-serif");
  bar.innerHTML = `<style>@media print{#ppb-print-bar{display:none!important}}</style>
    <button type="button" style="width:100%;max-width:420px;min-height:52px;border:none;border-radius:12px;background:#1a1a2e;color:#f4d03f;font-size:18px;font-weight:700;font-family:inherit;cursor:pointer">← ກັບໄປ POS</button>
    <div data-hint style="display:none;font-size:14px;line-height:1.5;margin-top:8px">ໜ້າພິມບໍ່ເປີດ? ອັບເດດ iOS ຂອງ iPhone ກ່ອນ ຫຼື ເປີດ POS ໃນ Safari ເພື່ອພິມ</div>`;
  bar.querySelector("button").addEventListener("click", (e) => { e.stopPropagation(); back(); });
  root.prepend(bar); // on top: the slip has the paper's width, so a bar fixed to the bottom can fall off a phone screen
  let opened = false;
  window.addEventListener("beforeprint", () => { opened = true; }, { once:true });
  setTimeout(() => { if (!opened) bar.querySelector("[data-hint]").style.display = "block"; }, 4000);
}

function printReceipt(order, shopInfo) {
  const cfg = stor.get("printerConfig", PRINTER_DEFAULT);

  // ── RawBT direct mode: send straight to the paired Bluetooth printer with no
  // print dialog (fastest). Requires the free RawBT app installed on Android. ──
  if (cfg.mode === "rawbt") {
    const a = document.createElement("a");
    a.href = "rawbt:" + encodeURIComponent(receiptText(order, shopInfo));
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 800);
    return;
  }

  // ── Dialog / system print mode (default): renders the styled receipt and
  // opens the Android print dialog. With RawBT set as the printer this prints
  // to the Bluetooth Xprinter AND keeps Lao text (printed as a rasterized image). ──
  const is80 = cfg.paperWidth === "80";
  const W = is80 ? "80mm" : "58mm";
  // The receipt is rendered at this FIXED pixel width (the print path maps roughly
  // a ~360px page to the full paper). Tunable per printer via Admin → Printer.
  const PW = Math.min(PRINT_WIDTH_MAX, Math.max(PRINT_WIDTH_MIN,
    Number(cfg.printWidth) || PRINTER_DEFAULT.printWidth));
  // Fonts tuned for the ~360px width. SIDE = even left/right margin (px).
  const F = { base:16, shop:24, lao:12, meta:16, item:16, row:17, grand:25, foc:22, foot:11, padY:10, side:12, logo:130 };

  const net = billDue(order);
  const esc = (s) => String(s).replace(/[&<>]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;" }[c]));
  const itemsHtml = order.items.map(it => {
    const addonText = (it.addons || []).map(a => `+ ${a.nameLao} (${formatKip(a.price)})`).join("<br>");
    const sweetText = it.sweetness ? sweetLabel(it.sweetness).replace(/^[^\s]+\s/, "") : ""; // drop leading emoji
    const unit = itemPrice(it);
    // English name on top (larger); Lao name + unit×qty inline underneath (smaller).
    return `<tr>
      <td style="padding:4px 0"><span class="iname">${esc(it.name)}</span><br><small>${esc(it.nameLao || "")}</small> <span class="unit">${formatKip(unit)} × ${it.qty}</span>${sweetText ? `<br><small>${sweetText}</small>` : ""}${addonText ? `<br><small>${addonText}</small>` : ""}</td>
      <td style="text-align:right;padding:4px 0;vertical-align:top;white-space:nowrap">${formatKip(unit * it.qty)}</td>
    </tr>`;
  }).join("");
  // Two-column header: item name | amount (unit price/qty now sits inline per item).
  const itemsHeader = `<tr class="ihead">
      <td style="padding:2px 0">ລາຍການ / Item</td>
      <td style="text-align:right;padding:2px 0">ລວມ / Amount</td>
    </tr>`;

  const payLabel = payInfo(order.payment).full + (order.bank ? ` · ${order.bank}` : "");
  const isFOC = !!payInfo(order.payment).free;
  // Remark / customer details — printed as a prominent boxed block (so the rider
  // can read the customer name, phone and address at a glance). Preserves line breaks.
  const remarkHtml = order.note
    ? `<div class="remark"><div class="remark-h">ລູກຄ້າ · Customer</div><div class="remark-b">${esc(order.note)}</div></div>`
    : "";
  // Optional shop logo, printed centered at the top (image/dialog mode only).
  const logoHtml = shopInfo.logo
    ? `<div class="logo"><img src="${shopInfo.logo}" alt=""></div>`
    : "";

  // All receipt styles are scoped under #ppb-print-root. The @media print block
  // hides the whole app (body > *) and shows ONLY the receipt, so the Android
  // print framework prints the receipt — not a screenshot of the app UI (which
  // is what happens when you print from a hidden iframe on Android tablets).
  // print-color-adjust:exact forces the black TOTAL bar to actually print.
  // Regular weight everywhere — on this thermal printer bold prints heavy/blurry
  // and is harder to read than regular (matches the cleaner RawBT direct look).
  // Emphasis comes from font SIZE and borders, not weight.
  const css = `
  @page{margin:0;size:${W} auto;}
  #ppb-print-root{display:block;width:${PW}px;max-width:${PW}px;margin:0 auto;font-family:'Courier New',monospace;font-weight:normal;font-size:${F.base}px;padding:${F.padY}px ${F.side}px ${F.padY + 10}px;color:#000;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  #ppb-print-root *{margin:0;padding:0;box-sizing:border-box;color:#000;font-weight:normal;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  #ppb-print-root small{font-size:${F.lao}px;}
  #ppb-print-root .logo{text-align:center;padding:4px 0 2px;}
  #ppb-print-root .logo img{max-width:${F.logo}px;max-height:${F.logo}px;width:auto;height:auto;filter:grayscale(1) contrast(2);}
  #ppb-print-root .header{text-align:center;padding:6px 0 8px;border-bottom:2px solid #000;}
  #ppb-print-root .shop-name{font-size:${F.shop}px;letter-spacing:1px;}
  #ppb-print-root .lao{font-size:${F.lao}px;}
  #ppb-print-root .meta{padding:8px 0;border-bottom:1px dashed #000;font-size:${F.meta}px;width:100%;}
  #ppb-print-root .meta td:first-child{width:38%;}
  #ppb-print-root .meta td:last-child{text-align:right;}
  #ppb-print-root .items{width:100%;border-collapse:collapse;padding:8px 0;}
  #ppb-print-root .items td{font-size:${F.item}px;vertical-align:top;}
  #ppb-print-root .items .iname{font-size:${F.item + 4}px;}
  #ppb-print-root .items .unit{font-size:${F.item}px;white-space:nowrap;}
  #ppb-print-root .items tr.ihead td{border-bottom:1px solid #000;padding-bottom:3px;}
  #ppb-print-root .divider{border-top:1px dashed #000;margin:6px 0;}
  #ppb-print-root .remark{padding:8px 10px;margin:6px 0;border:2px solid #000;}
  #ppb-print-root .remark-h{font-size:${F.meta}px;margin-bottom:4px;}
  #ppb-print-root .remark-b{font-size:${F.row}px;white-space:pre-wrap;word-break:break-word;line-height:1.45;}
  #ppb-print-root .row{display:flex;justify-content:space-between;margin:3px 0;font-size:${F.row}px;}
  #ppb-print-root .subtotal{border-top:1px dashed #000;padding-top:6px;margin-top:6px;}
  #ppb-print-root .grand{font-size:${F.grand}px;border-top:3px solid #000;border-bottom:3px solid #000;padding:7px 0;margin-top:8px;}
  #ppb-print-root .grand span{color:#000 !important;}
  #ppb-print-root .footer{text-align:center;font-size:${F.foot}px;padding:8px 0;border-top:1px dashed #000;margin-top:6px;}
  #ppb-print-root .foc{text-align:center;font-size:${F.foc}px;border:2px solid #000;padding:6px;margin:6px 0;}`;

  const bodyHtml = `${logoHtml}
<div class="header">
  <div class="shop-name">${esc(shopInfo.name.toUpperCase())}</div>
  <div class="lao">${esc(shopInfo.nameLao)}</div>
  <div class="lao">${esc(shopInfo.addressEn)}</div>
  <div class="lao">${esc(shopInfo.address)}</div>
  <div class="lao">${esc(shopInfo.phone)}</div>
</div>
${isFOC ? '<div class="foc">★ FOC / ຟຣີ ★</div>' : ""}
<table class="meta">
  <tr><td>ໃບບິນ #</td><td>${order.id.toUpperCase()}</td></tr>
  <tr><td>ວັນທີ</td><td>${fmtDT(order.date)}</td></tr>
  <tr><td>ພະນັກງານ</td><td>${esc(order.cashier || "—")}</td></tr>
  <tr><td>ຈ່າຍ</td><td>${payLabel}</td></tr>
  ${order.voidReason ? `<tr><td>★ ຍົກເລີກ</td><td>${esc(order.voidReason)}</td></tr>` : ""}
</table>
${remarkHtml}
<table class="items">${itemsHeader}${itemsHtml}</table>
<div class="row subtotal"><span>ລວມຍ່ອຍ / Subtotal (${order.items.reduce((s,i)=>s+i.qty,0)})</span><span>${formatKip(order.total)}</span></div>
${order.discount > 0 ? `<div class="row"><span>ສ່ວນຫຼຸດ / Discount</span><span>-${formatKip(order.discount)}</span></div>` : ""}
${dlvShop(order) > 0 ? `<div class="row"><span>ຄ່າຈັດສົ່ງ / Delivery</span><span>${formatKip(dlvShop(order))}</span></div>` : ""}
<div class="row grand"><span>ທັງໝົດ / TOTAL</span><span>${isFOC ? "FOC ★" : formatKip(net)}</span></div>
${order.payment === "cash" && order.received ? `
<div class="row"><span>ຮັບເງິນ / Cash</span><span>${formatKip(order.received)}</span></div>
<div class="row"><span>ເງິນທອນ / Change</span><span>${formatKip(order.received - net)}</span></div>` : ""}
${dlvFee(order) > dlvShop(order) ? `<div class="row subtotal"><span>ຄ່າຈັດສົ່ງ (ຈ່າຍກັບຄົນສົ່ງ)<br>Delivery, pay driver</span><span>${formatKip(dlvFee(order))}</span></div>` : ""}
<div class="footer">${esc(shopInfo.footer)}<br><small>v${BUILD_VERSION}</small></div>`;

  // IMPORTANT: This tablet's Android/RawBT print path renders the page using
  // SCREEN styles (it ignores @media print). So instead of a print-only stylesheet
  // we PHYSICALLY swap the on-screen DOM: hide the React app (#root) and show only
  // the receipt, call print(), then restore. Whatever media the printer uses, the
  // only thing on the page is the receipt.
  document.getElementById("ppb-print-style")?.remove();
  document.getElementById("ppb-print-root")?.remove();

  const styleEl = document.createElement("style");
  styleEl.id = "ppb-print-style";
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  const rootEl = document.createElement("div");
  rootEl.id = "ppb-print-root";
  rootEl.innerHTML = bodyHtml;
  document.body.appendChild(rootEl);

  const prevScrollY = window.scrollY;
  // Hide every on-screen layer except the receipt. We hide immediately (so the app
  // is never briefly captured) AND again at print time (to catch anything a React
  // re-render added, e.g. saving the remark) — hiddenSet stops double-hiding.
  const hidden = []; // { el, prev }
  const hiddenSet = new Set();
  const hideAll = () => {
    Array.from(document.body.children).forEach(el => {
      if (el.id === "ppb-print-root" || hiddenSet.has(el)) return;
      hidden.push({ el, prev: el.style.display });
      hiddenSet.add(el);
      el.style.display = "none";
    });
  };
  hideAll(); // hide the app right now, before the print dialog can capture it

  const printStart = { t: 0 };
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    hidden.forEach(({ el, prev }) => { el.style.display = prev; }); // bring the app back
    document.getElementById("ppb-print-style")?.remove();
    document.getElementById("ppb-print-root")?.remove();
    window.removeEventListener("afterprint", guardedRestore);
    window.removeEventListener("focus", guardedRestore);
    document.removeEventListener("visibilitychange", onVis);
    window.scrollTo(0, prevScrollY);
  };
  // CRITICAL: the receipt must stay on screen for the ENTIRE time the Android
  // print dialog is open. That dialog RE-CAPTURES the page whenever the user
  // changes a setting (paper size, colour, etc.); if we restore the app too early,
  // the re-capture grabs the app/popup instead of the receipt (exactly the bug
  // seen: first preview correct, then it flips to the popup after a setting change).
  //
  // So restore only when the dialog CLOSES. The reliable signals for that are
  // afterprint / focus-return / visibility-visible — but each of those can also
  // fire in the split second the dialog is OPENING. Guard with a 1.5s minimum so
  // only a close (which happens later) triggers restore. A 3-min hard fallback
  // (in fire) guarantees the app is never stuck hidden.
  const guardedRestore = () => { if (printStart.t && Date.now() - printStart.t > 1500) setTimeout(restore, 250); };
  const onVis = () => { if (document.visibilityState === "visible") guardedRestore(); };
  window.addEventListener("afterprint", guardedRestore);
  window.addEventListener("focus", guardedRestore);
  document.addEventListener("visibilitychange", onVis);
  addPrintExit(rootEl, restore);

  let fired = false;
  const fire = () => {
    if (fired || restored) return; // already sent back to the app
    fired = true;
    hideAll(); // re-hide in case a re-render added a new layer since we first hid
    window.scrollTo(0, 0);
    // Force a reflow + two animation frames so the browser actually PAINTS the
    // receipt (everything else hidden) before the print pipeline captures it.
    void document.body.offsetHeight;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      printStart.t = Date.now(); // start the 1.5s guard window before opening the dialog
      try { window.print(); }
      catch (e) { alert("ພິມບໍ່ໄດ້ / Print failed: " + e.message); restore(); return; }
      // Long fallback ONLY (3 min): the dialog can stay open a while as the user
      // changes settings — restoring sooner would break the re-generated preview.
      setTimeout(restore, 180000);
    }));
  };

  // If there's a logo (data URL), wait for it to decode so it isn't blank; else
  // a short tick for layout. Then swap in the receipt and print.
  const logoImg = rootEl.querySelector(".logo img");
  if (logoImg && !logoImg.complete) {
    logoImg.onload = logoImg.onerror = () => setTimeout(fire, 120);
    setTimeout(fire, 1500); // fallback if the image events never fire
  } else {
    setTimeout(fire, 200);
  }
}

// ============================================================
// CUSTOM ORDER MODAL
// ============================================================
// One-off orders (160 éclairs, a cake to a customer's design) used to become menu
// items that stayed on the cashier's screen forever. This puts the line straight in
// the cart instead. It is stored in the sale like any other item; `custom` marks it.
function CustomItemModal({ item, onSave, onRemove, onCancel }) {
  const [name, setName] = useState(item?.name || "");
  const [detail, setDetail] = useState(item?.nameLao || "");
  const [price, setPrice] = useState(item ? String(item.price) : "");
  const [qty, setQty] = useState(item ? String(item.qty) : "1");
  const p = Math.round(Number(price)), n = Math.round(Number(qty));
  const ok = name.trim() !== "" && p > 0 && n > 0;
  const field = { width:"100%",padding:"11px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",fontSize:16,boxSizing:"border-box",fontFamily:"inherit" };
  const label = { display:"block",fontSize:13,fontWeight:600,color:"var(--ink2,#374151)",marginBottom:12 };
  const submit = (e) => {
    e.preventDefault();
    if (ok) onSave({ id: item?.id || `custom-${genId()}`, custom: true, cat: "custom", emoji: "🎁", name: name.trim(), nameLao: detail.trim(), price: p, qty: n, addons: [] });
  };
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1100 }}>
      <form onSubmit={submit} style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",maxWidth:420,width:"92%",maxHeight:"90vh",overflowY:"auto",padding:20,boxSizing:"border-box" }}>
        <div style={{ fontSize:18,fontWeight:700,marginBottom:14 }}>🎁 ສັ່ງພິເສດ</div>
        <label style={label}>ຊື່ສິນຄ້າ
          <input autoFocus value={name} onChange={e=>setName(e.target.value)} maxLength={60} placeholder="ເອແຄຄຣີມ" style={{ ...field,marginTop:4 }} />
        </label>
        <label style={label}>ລາຍລະອຽດ (ບໍ່ບັງຄັບ)
          <input value={detail} onChange={e=>setDetail(e.target.value)} maxLength={120} placeholder="ວັນຮັບ, ລົດຊາດ, ຂໍ້ຄວາມໜ້າເຄັກ" style={{ ...field,marginTop:4 }} />
        </label>
        <div style={{ display:"grid",gridTemplateColumns:"2fr 1fr",gap:10 }}>
          <label style={label}>ລາຄາຕໍ່ໜ່ວຍ (₭)
            <input type="number" inputMode="numeric" min="1" value={price} onChange={e=>setPrice(e.target.value)} placeholder="11000" style={{ ...field,marginTop:4 }} />
          </label>
          <label style={label}>ຈຳນວນ
            <input type="number" inputMode="numeric" min="1" value={qty} onChange={e=>setQty(e.target.value)} style={{ ...field,marginTop:4 }} />
          </label>
        </div>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"baseline",padding:"12px 0",borderTop:"1px solid var(--line,#e5e7eb)" }}>
          <span style={{ fontSize:14,color:"var(--mute,#6b7280)" }}>ລວມ</span>
          <span style={{ fontSize:22,fontWeight:700 }}>{formatKip(p > 0 && n > 0 ? p * n : 0)}</span>
        </div>
        <button type="submit" disabled={!ok} style={{ width:"100%",padding:13,border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:15,cursor:ok?"pointer":"default",background:ok?"var(--hi,#f4d03f)":"var(--line,#e5e7eb)",color:ok?"var(--ink,#1a1a2e)":"var(--mute,#6b7280)" }}>{item ? "ບັນທຶກ" : "ເພີ່ມໃສ່ລາຍການ"}</button>
        <div style={{ display:"flex",gap:8,marginTop:8 }}>
          {item && <button type="button" onClick={onRemove} style={{ flex:1,padding:11,background:"var(--card,#fff)",color:"var(--bad,#dc2626)",border:"1px solid #fecaca",borderRadius:"calc(10px * var(--r,1))",fontWeight:600,fontSize:14,cursor:"pointer" }}>ລຶບອອກ</button>}
          <button type="button" onClick={onCancel} style={{ flex:1,padding:11,background:"var(--soft,#f3f4f6)",color:"var(--ink2,#374151)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:600,fontSize:14,cursor:"pointer" }}>ຍົກເລີກ</button>
        </div>
      </form>
    </div>
  );
}

// ============================================================
// ADDON SELECTOR MODAL
// ============================================================
function AddonModal({ item, addons, onConfirm, onCancel }) {
  const [selected, setSelected] = useState([]);
  const [sweetness, setSweetness] = useState("normal");

  // Show paid add-ons only for coffee/matcha; sweetness shows for all drinks
  const showAddons = ADDON_CATEGORIES.includes(item.cat) && addons.length > 0;

  const groups = {};
  if (showAddons) addons.forEach(a => { if (!groups[a.group]) groups[a.group] = []; groups[a.group].push(a); });

  const toggle = (addon) => {
    const exists = selected.find(s => s.id === addon.id);
    if (exists) {
      setSelected(selected.filter(s => s.id !== addon.id));
    } else {
      // Milk group is single-select
      if (addon.group === "milk") {
        setSelected([...selected.filter(s => s.group !== "milk"), addon]);
      } else {
        setSelected([...selected, addon]);
      }
    }
  };

  const addonTotal = selected.reduce((s, a) => s + a.price, 0);
  const finalPrice = item.price + addonTotal;

  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000 }}>
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",maxWidth:420,width:"90%",maxHeight:"90vh",display:"flex",flexDirection:"column" }}>
        <div style={{ padding:"18px 20px",borderBottom:"1px solid var(--soft,#f3f4f6)" }}>
          <div style={{ display:"flex",alignItems:"center",gap:10 }}>
            <span style={{ fontSize:32 }}>{item.emoji}</span>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:16,fontWeight:700 }}>{item.name}</div>
              <div style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>{item.nameLao} · {formatKip(item.price)}</div>
            </div>
          </div>
        </div>

        <div style={{ flex:1,overflowY:"auto",padding:"14px 20px" }}>
          {/* Sweetness Level — free, all drinks */}
          <div style={{ marginBottom:16 }}>
            <div style={{ fontSize:13,fontWeight:700,color:"var(--ink,#1a1a2e)",marginBottom:8 }}>
              🍬 ລະດັບຄວາມຫວານ / Sweetness
              <span style={{ fontSize:10,color:"var(--ok,#16a34a)",fontWeight:400,marginLeft:6 }}>(ບໍ່ຄິດເງິນເພີ່ມ / free)</span>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
              {SWEETNESS_LEVELS.map(sw => {
                const isOn = sweetness === sw.id;
                return (
                  <button key={sw.id} onClick={() => setSweetness(sw.id)} style={{
                    padding:"10px 12px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",textAlign:"left",
                    border: isOn ? "2px solid var(--price,#7c3aed)" : "1px solid var(--line,#e5e7eb)",
                    background: isOn ? "var(--price,#7c3aed)" : "var(--card,#fff)",
                    color: isOn ? "#fff" : "var(--ink2,#374151)",
                  }}>
                    <div style={{ fontSize:13,fontWeight:600 }}>{isOn && "✓ "}{sw.emoji} {sw.lao}</div>
                    <div style={{ fontSize:11,color: isOn ? "#e9d5ff" : "var(--mute,#6b7280)" }}>{sw.en}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {Object.entries(groups).map(([groupId, groupAddons]) => (
            <div key={groupId} style={{ marginBottom:16 }}>
              <div style={{ fontSize:13,fontWeight:700,color:"var(--ink,#1a1a2e)",marginBottom:8 }}>
                {ADDON_GROUPS[groupId] || groupId}
                {groupId === "milk" && <span style={{ fontSize:10,color:"var(--mute,#6b7280)",fontWeight:400,marginLeft:6 }}>(ເລືອກ 1)</span>}
              </div>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
                {groupAddons.map(a => {
                  const isOn = selected.find(s => s.id === a.id);
                  return (
                    <button key={a.id} onClick={() => toggle(a)} style={{
                      padding:"10px 12px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",textAlign:"left",
                      border: isOn ? "2px solid var(--bar,#1a1a2e)" : "1px solid var(--line,#e5e7eb)",
                      background: isOn ? "var(--bar,#1a1a2e)" : "var(--card,#fff)",
                      color: isOn ? "var(--gold,#f4d03f)" : "var(--ink2,#374151)",
                    }}>
                      <div style={{ fontSize:13,fontWeight:600 }}>{isOn && "✓ "}{a.name}</div>
                      <div style={{ fontSize:11,color: isOn ? "var(--gold,#fde68a)" : "var(--mute,#6b7280)" }}>{a.nameLao}</div>
                      <div style={{ fontSize:12,fontWeight:700,marginTop:3,color: isOn ? "var(--gold,#fde68a)" : "var(--price,#7c3aed)" }}>+{formatKip(a.price)}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div style={{ padding:"14px 20px",borderTop:"1px solid var(--soft,#f3f4f6)",background:"var(--panel,#f9f6f0)" }}>
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:10,fontWeight:700,fontSize:16 }}>
            <span>ລາຄາລວມ</span>
            <span style={{ color:"var(--price,#7c3aed)" }}>{formatKip(finalPrice)}</span>
          </div>
          <div style={{ display:"flex",gap:8 }}>
            <button onClick={onCancel} style={{ flex:1,padding:12,background:"var(--soft,#f3f4f6)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:600,cursor:"pointer" }}>ຍົກເລີກ</button>
            <button onClick={() => onConfirm(selected, sweetness)} style={{ flex:2,padding:12,background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>+ ເພີ່ມໃສ່ກະຕ່າ</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// RECEIPT MODAL
// ============================================================
function ReceiptModal({ order, shopInfo, onClose, onSaveRemark }) {
  const net = billDue(order);
  const isFOC = !!payInfo(order.payment).free;
  const payLabel = `${payInfo(order.payment).icon} ${payInfo(order.payment).full}`
    + (order.bank ? ` · ${order.bank}` : "");
  const [remark, setRemark] = useState(order.note || "");
  const doPrint = () => {
    const o = { ...order, note: remark.trim() };
    if (onSaveRemark && remark.trim() !== (order.note || "")) onSaveRemark(o); // persist + sync the edit
    // Close this popup BEFORE printing so it can't be captured by the printer.
    // (On Android the print grabs the on-screen layers; if this modal is still up
    // it prints the modal instead of the generated receipt.) printReceipt runs
    // after the modal has unmounted.
    onClose();
    setTimeout(() => printReceipt(o, shopInfo), 80);
  };

  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.65)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:999 }}>
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",maxWidth:360,width:"90%",fontFamily:"monospace",maxHeight:"92vh",display:"flex",flexDirection:"column",overflow:"hidden" }}>
       <div style={{ flex:1,minHeight:0,overflowY:"auto" }}>
        <div style={{ background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",padding:"18px 24px 14px",borderRadius:"12px 12px 0 0",textAlign:"center" }}>
          {shopInfo.logo && <img src={shopInfo.logo} alt="logo" style={{ maxWidth:90,maxHeight:64,objectFit:"contain",marginBottom:8 }} />}
          <div style={{ fontSize:20,fontWeight:700,letterSpacing:2 }}>{shopInfo.name.toUpperCase()}</div>
          <div style={{ fontSize:11,color:"var(--gold,#fde68a)",marginTop:2 }}>{shopInfo.nameLao}</div>
        </div>
        <div style={{ padding:"12px 18px",background:"var(--panel,#f9f6f0)",borderBottom:"1px dashed #ccc",fontSize:11,color:"#555",textAlign:"center" }}>
          <div>{shopInfo.addressEn}</div><div>{shopInfo.address}</div>
          <div style={{ color:"#888",marginTop:3 }}>{shopInfo.phone}</div>
        </div>
        {isFOC && <div style={{ background:"#dcfce7",color:"var(--ok,#16a34a)",textAlign:"center",fontWeight:900,fontSize:18,padding:8 }}>★ FOC / ຟຣີ ★</div>}
        {order.voidReason && <div style={{ background:"#fee2e2",color:"var(--bad,#dc2626)",textAlign:"center",fontWeight:700,fontSize:13,padding:8 }}>★ ຍົກເລີກ: {order.voidReason}</div>}
        <div style={{ padding:"10px 18px",borderBottom:"1px dashed #ddd",fontSize:12,background:"var(--card,#fff)" }}>
          {[["ໃບບິນ #",order.id.toUpperCase()],["ວັນທີ",fmtDT(order.date)],["ພະນັກງານ",order.cashier||"—"],["ຈ່າຍ",payLabel]].map(([l,v])=>(
            <div key={l} style={{ display:"flex",justifyContent:"space-between",marginBottom:3 }}><span style={{ color:"#888" }}>{l}</span><span style={{ fontWeight:600 }}>{v}</span></div>
          ))}
        </div>
        <div style={{ padding:"10px 18px",background:"var(--card,#fff)",maxHeight:240,overflowY:"auto" }}>
          {order.items.map((it,i)=>{
            const lp = itemPrice(it);
            return (
              <div key={i} style={{ marginBottom:8 }}>
                <div style={{ display:"flex",justifyContent:"space-between",fontSize:13 }}>
                  <div style={{ fontWeight:500 }}>{it.emoji} {it.name}</div>
                  <div style={{ fontWeight:600 }}>{formatKip(lp*it.qty)}</div>
                </div>
                <div style={{ fontSize:11,color:"#888",display:"flex",justifyContent:"space-between" }}>
                  <span>{it.nameLao}</span><span>{it.qty} × {formatKip(lp)}</span>
                </div>
                {it.sweetness && <div style={{ fontSize:11,color:"var(--ok,#16a34a)",paddingLeft:14 }}>{sweetLabel(it.sweetness)}</div>}
                {(it.addons || []).map(a => (
                  <div key={a.id} style={{ fontSize:11,color:"var(--price,#7c3aed)",paddingLeft:14 }}>+ {a.nameLao} ({formatKip(a.price)})</div>
                ))}
              </div>
            );
          })}
        </div>
        <div style={{ padding:"10px 18px",borderTop:"1px dashed #ddd",background:"var(--panel,#f9f6f0)" }}>
          <div style={{ display:"flex",justifyContent:"space-between",fontSize:13,color:"#666" }}>
            <span>ລວມ ({order.items.reduce((s,i)=>s+i.qty,0)})</span><span>{formatKip(order.total)}</span>
          </div>
          {order.discount > 0 && <div style={{ display:"flex",justifyContent:"space-between",fontSize:13,color:"var(--bad,#dc2626)",marginTop:3 }}><span>ສ່ວນຫຼຸດ</span><span>-{formatKip(order.discount)}</span></div>}
          {dlvShop(order) > 0 && <div style={{ display:"flex",justifyContent:"space-between",fontSize:13,color:"#666",marginTop:3 }}><span>ຄ່າຈັດສົ່ງ</span><span>{formatKip(dlvShop(order))}</span></div>}
          <div style={{ display:"flex",justifyContent:"space-between",fontSize:18,fontWeight:700,marginTop:8,borderTop:"2px solid var(--bar,#1a1a2e)",paddingTop:8 }}>
            <span>ທັງໝົດ</span>
            <span style={{ color:isFOC?"var(--ok,#16a34a)":"var(--ink,#1a1a2e)" }}>{isFOC?"FOC ★":formatKip(net)}</span>
          </div>
          {order.payment==="cash" && order.received && (
            <>
              <div style={{ display:"flex",justifyContent:"space-between",fontSize:13,marginTop:4,color:"var(--ok,#16a34a)" }}><span>ຮັບ</span><span>{formatKip(order.received)}</span></div>
              <div style={{ display:"flex",justifyContent:"space-between",fontSize:13,color:"var(--price,#7c3aed)" }}><span>ທອນ</span><span>{formatKip(order.received-net)}</span></div>
            </>
          )}
          {dlvFee(order) > dlvShop(order) && <div style={{ display:"flex",justifyContent:"space-between",gap:8,fontSize:13,color:"#666",marginTop:6 }}><span>ຄ່າຈັດສົ່ງ (ຈ່າຍກັບຄົນສົ່ງ)</span><span>{formatKip(dlvFee(order))}</span></div>}
        </div>
        <div style={{ padding:"8px 18px 14px",textAlign:"center",fontSize:11,color:"#888",background:"var(--panel,#f9f6f0)",borderTop:"1px dashed #ddd" }}>{shopInfo.footer}</div>
        <div style={{ padding:"10px 16px 4px",background:"var(--panel,#f9f6f0)",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)"}}>
          <div style={{ fontSize:12,fontWeight:700,color:"var(--ink2,#374151)",marginBottom:5 }}>📝 ໝາຍເຫດ / Remark <span style={{ fontWeight:400,color:"var(--faint,#9ca3af)" }}>(ຊື່ລູກຄ້າ, ເບີໂທ, ທີ່ຢູ່)</span></div>
          <textarea value={remark} onChange={e=>setRemark(e.target.value)} rows={3} placeholder={"ຊື່ລູກຄ້າ / Name\nເບີໂທ / Phone\nທີ່ຢູ່ / Address"} style={{ width:"100%",padding:"8px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",fontSize:13,boxSizing:"border-box",resize:"vertical",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)"}} />
        </div>
       </div>
        {/* Outside the scrolling part, so a long bill never pushes them off the screen. */}
        <div style={{ display:"flex",gap:8,padding:"10px 16px 14px",background:"var(--panel,#f9f6f0)",borderTop:"1px solid var(--line,#e5e7eb)",flexShrink:0 }}>
          <button onClick={doPrint} style={{ flex:1,minHeight:48,padding:10,background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:600,cursor:"pointer",fontSize:14 }}>🖨️ ພິມ</button>
          <button onClick={onClose} style={{ flex:1,minHeight:48,padding:10,background:"var(--line,#e5e7eb)",color:"var(--ink2,#374151)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:600,cursor:"pointer",fontSize:14 }}>✕ ປິດ</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// PAYMENT QR
// ============================================================
// ── Payment QR with the bill's amount ──
// The bank's printed shop QR is Lao QR (EMV format: tag + 2-digit length + value).
// Adding tag 54 (amount), marking it single-use (tag 01 = 12) and recomputing the
// checksum (tag 63) gives a code that opens the bank app with the amount filled in.
// Kept in the code, not in settings: settings can be edited from any device, and a
// changed code would send customers' money to someone else.
// A bank is listed only once its app has been tested with an amount.
const BANK_QR = {
  BCEL: "00020101021115312031041800520446mch6a6ada372e7f38590016A00526628466257701082771041802030020316mch6a6ada372e7f65204581253034185802LA5925 PAN PAN BAKERY SOUPHANSA6002VT62200716stk6a6adaa95fac76304DB99",
  LDB: "00020101021115312031041800520446CH26217QIEP911038680016A00526628466257701087003041802030020325LRV26217VUY02HK1XQZ85DLLA5204546253034185802LA5915PAN PAN BAKERY 6015Vientiane Capit6304C9E0",
};
const emvCrc = (s) => {
  let c = 0xffff;
  for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, "0");
};
const bankQrWithAmount = (base, amount) => {
  let out = "";
  for (let i = 0; i < base.length;) {
    const tag = base.slice(i, i + 2), n = Number(base.slice(i + 2, i + 4)), v = base.slice(i + 4, i + 4 + n), amt = String(Math.round(amount));
    i += 4 + n;
    if (tag === "54" || tag === "63") continue;
    out += tag === "01" ? "010212" : tag + String(n).padStart(2, "0") + v;
    if (tag === "53") out += "54" + String(amt.length).padStart(2, "0") + amt;
  }
  out += "6304";
  return out + emvCrc(out);
};

// Small QR encoder (byte mode, error level M, sizes 1-13) so no library is needed.
// Returns rows of booleans, true = black.
function qrMatrix(text) {
  const data = [...text].map(c => c.charCodeAt(0)); // bank codes are plain ASCII
  const ECC = [0,10,16,26,18,24,16,18,22,22,26,30,22,22], BLOCKS = [0,1,1,1,2,2,4,4,4,5,5,5,8,9];
  const rawBits = (v) => { let r = (16 * v + 128) * v + 64; if (v > 1) { const n = (v / 7 | 0) + 2; r -= (25 * n - 10) * n - 55; if (v > 6) r -= 36; } return r; };
  let ver = 1, dataLen, lenBits;
  for (;; ver++) {
    if (ver > 13) throw new Error("QR text too long");
    dataLen = (rawBits(ver) / 8 | 0) - ECC[ver] * BLOCKS[ver]; lenBits = ver < 10 ? 8 : 16;
    if (4 + lenBits + data.length * 8 <= dataLen * 8) break;
  }
  const bits = [], put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >>> i & 1); };
  put(4, 4); put(data.length, lenBits); data.forEach(b => put(b, 8));
  put(0, Math.min(4, dataLen * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
  for (let p = 0xec; bits.length < dataLen * 8; p ^= 0xec ^ 0x11) put(p, 8);
  const bytes = []; for (let i = 0; i < bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  // Reed-Solomon error correction, block by block, then interleaved
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= (y >>> i & 1) * x; } return z; };
  const eccLen = ECC[ver], nb = BLOCKS[ver], raw = rawBits(ver) / 8 | 0, gen = Array(eccLen).fill(0); gen[eccLen - 1] = 1;
  for (let i = 0, root = 1; i < eccLen; i++, root = mul(root, 2)) for (let j = 0; j < eccLen; j++) gen[j] = mul(gen[j], root) ^ (gen[j + 1] || 0);
  const shortN = nb - raw % nb, shortLen = (raw / nb | 0) - eccLen, blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = bytes.slice(k, k += shortLen + (i < shortN ? 0 : 1)), rem = Array(eccLen).fill(0);
    for (const b of d) { const f = b ^ rem.shift(); rem.push(0); gen.forEach((g, j) => { rem[j] ^= mul(g, f); }); }
    blocks.push([d, rem]);
  }
  const all = [];
  for (let i = 0; i <= shortLen; i++) blocks.forEach(([d]) => { if (i < d.length) all.push(d[i]); });
  for (let i = 0; i < eccLen; i++) blocks.forEach(([, e]) => all.push(e[i]));
  // Fixed patterns
  const size = ver * 4 + 17, m = Array.from({ length: size }, () => Array(size).fill(false)), fixed = m.map(r => r.map(() => false));
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < size && y < size) { m[y][x] = !!v; fixed[y][x] = true; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, r !== 2 && r !== 4); }
  if (ver > 1) {
    const n = (ver / 7 | 0) + 2, step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2, pos = [6]; for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    pos.forEach((cx, i) => pos.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  }
  if (ver > 6) { let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = ver << 12 | r; for (let i = 0; i < 18; i++) { const a = size - 11 + i % 3, c = i / 3 | 0; set(a, c, b >>> i & 1); set(c, a, b >>> i & 1); } }
  const format = (mask) => { let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = (mask << 10 | r) ^ 0x5412, bit = (i) => b >>> i & 1;
    for (let i = 0; i < 6; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true); };
  format(0);
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) { const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - v : v; if (!fixed[y][x] && i < all.length * 8) { m[y][x] = !!(all[i >>> 3] >>> (7 - (i & 7)) & 1); i++; } } }
  // Pick the mask that is easiest to scan
  const MASKS = [(x,y)=>(x+y)%2, (x,y)=>y%2, (x)=>x%3, (x,y)=>(x+y)%3, (x,y)=>((x/3|0)+(y/2|0))%2, (x,y)=>x*y%2+x*y%3, (x,y)=>(x*y%2+x*y%3)%2, (x,y)=>((x+y)%2+x*y%3)%2];
  const flip = (k) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[k](x, y) === 0) m[y][x] = !m[y][x]; };
  const score = () => {
    let p = 0, dark = 0;
    for (const g of [m, m[0].map((_, x) => m.map(r => r[x]))]) for (const row of g) {
      for (let a = 0; a < size;) { let b = a; while (b < size && row[b] === row[a]) b++; if (b - a >= 5) p += b - a - 2; a = b; }
      const s = row.map(Number).join(""); for (const f of ["10111010000", "00001011101"]) for (let a = s.indexOf(f); a >= 0; a = s.indexOf(f, a + 1)) p += 40;
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { dark += m[y][x]; if (x && y && m[y][x] === m[y-1][x] && m[y][x] === m[y][x-1] && m[y][x] === m[y-1][x-1]) p += 3; }
    return p + Math.floor(Math.abs(dark * 20 / (size * size) - 10)) * 10;
  };
  let best = 0, low = Infinity;
  for (let k = 0; k < 8; k++) { flip(k); format(k); const s = score(); if (s < low) { low = s; best = k; } flip(k); }
  flip(best); format(best);
  return m;
}

// Turned towards the customer: their order on the left, the code on the right.
// On a narrow screen the code comes first and the order stands under it.
function QRModal({ items, subtotal, discount, delivery = 0, toDriver = 0, amount, bank, onConfirm, onCancel }) {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => { const f = () => setWidth(window.innerWidth); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  // Read from across the counter: as large as fits, one step down for a long order so more of it shows at once.
  const wide = width >= 640, big = (width >= 1000 ? 23 : wide ? 20 : 19) - (wide && items.length > 6 ? 3 : 0), small = big - 5;
  const m = qrMatrix(bankQrWithAmount(BANK_QR[bank], amount)), n = m.length + 8; // 4 blank modules each side
  const d = m.map((row, y) => row.map((v, x) => v ? `M${x + 4} ${y + 4}h1v1h-1z` : "").join("")).join("");
  const count = items.reduce((a, it) => a + it.qty, 0);
  const line = { display:"flex",justifyContent:"space-between",gap:10,fontSize:big-2,color:"var(--ink2,#374151)",marginTop:6 };
  const order = (
    <div data-qr="order" style={{ display:"flex",flexDirection:"column",minWidth:0,minHeight:0,textAlign:"left",background:"var(--softer,#f9fafb)",borderRadius:"calc(12px * var(--r,1))",padding:"14px 16px",boxSizing:"border-box",...(wide?{ flex:width>=1000?"1.35 1 0":"1 1 0" }:{ marginTop:12 }) }}>
      <div style={{ fontSize:big,fontWeight:700,marginBottom:6 }}>ລາຍການຂອງທ່ານ <span style={{ fontSize:small,fontWeight:500,color:"var(--mute,#6b7280)" }}>Your order</span></div>
      <div data-qr="list" style={{ ...(wide?{ flex:"1 1 auto",minHeight:0,overflowY:"auto" }:null) }}>
        {items.map(it => {
          const main = (it.custom ? it.name : it.nameLao) || it.name, sub = it.custom ? it.nameLao : it.name;
          return (
            <div key={cartKey(it)} style={{ display:"flex",gap:10,alignItems:"flex-start",padding:"8px 0",borderTop:"1px solid var(--line,#e5e7eb)" }}>
              <span style={{ fontSize:big,fontWeight:700,minWidth:big*1.7,lineHeight:1.4 }}>{it.qty}×</span>
              <div style={{ flex:1,minWidth:0,overflowWrap:"anywhere" }}>
                <div style={{ fontSize:big,fontWeight:600,lineHeight:1.4 }}>{main}</div>
                {sub && sub !== main && <div style={{ fontSize:small,color:"var(--mute,#6b7280)" }}>{sub}</div>}
                {it.sweetness && <div style={{ fontSize:small,color:"var(--ok2,#15803d)" }}>{sweetLabel(it.sweetness)}</div>}
                {(it.addons || []).map(a => <div key={a.id} style={{ fontSize:small,color:"var(--price,#7c3aed)" }}>+ {a.nameLao || a.name} ({formatKip(a.price)})</div>)}
              </div>
              <div style={{ textAlign:"right",whiteSpace:"nowrap" }}>
                <div style={{ fontSize:big,fontWeight:700,lineHeight:1.4 }}>{formatKip(itemPrice(it) * it.qty)}</div>
                {it.qty > 1 && <div style={{ fontSize:small,color:"var(--mute,#6b7280)" }}>{formatKip(itemPrice(it))}</div>}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ borderTop:"2px solid var(--bar,#1a1a2e)",paddingTop:4,flexShrink:0 }}>
        {(discount > 0 || delivery > 0) && <div style={line}><span>ລວມ</span><span>{formatKip(subtotal)}</span></div>}
        {discount > 0 && <div style={{ ...line,color:"var(--bad,#dc2626)" }}><span>ສ່ວນຫຼຸດ / Discount</span><span>-{formatKip(discount)}</span></div>}
        {delivery > 0 && <div style={line}><span>ຄ່າຈັດສົ່ງ / Delivery</span><span>{formatKip(delivery)}</span></div>}
        <div style={{ ...line,alignItems:"baseline",fontSize:big+4,fontWeight:700,color:"var(--ink,#1a1a2e)" }}><span>ທັງໝົດ <span style={{ fontSize:small,fontWeight:500,color:"var(--mute,#6b7280)" }}>{count} ລາຍການ</span></span><span>{formatKip(amount)}</span></div>
        {toDriver > 0 && <div style={{ ...line,fontSize:small }}><span>ຄ່າຈັດສົ່ງ ຈ່າຍກັບຄົນສົ່ງ / Pay driver</span><span style={{ whiteSpace:"nowrap" }}>{formatKip(toDriver)}</span></div>}
      </div>
    </div>
  );
  const code = (
    <div data-qr="code" style={{ minWidth:0,...(wide?{ flex:"1 1 0",alignSelf:"center" }:null) }}>
      <div style={{ fontSize:18,fontWeight:700 }}>📲 ສະແກນເພື່ອຈ່າຍ · {bank}</div>
      <div style={{ fontSize:32,fontWeight:800,color:"var(--ink,#1a1a2e)",margin:"4px 0" }}>{formatKip(amount)}</div>
      <svg data-qr="svg" viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" style={{ display:"block",width:"100%",maxWidth:"min(360px, 52vh)",margin:"0 auto",background:"#fff" }}><path d={d} fill="#000" /></svg>
    </div>
  );
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1100,padding:12 }}>
      <div role="dialog" aria-label="QR" style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",padding:18,maxWidth:wide?1120:420,width:"100%",maxHeight:"100%",boxSizing:"border-box",textAlign:"center",display:"flex",flexDirection:"column" }}>
        <div style={wide?{ display:"flex",gap:18,flex:"1 1 auto",minHeight:0 }:{ flex:"1 1 auto",minHeight:0,overflowY:"auto" }}>{wide ? <>{order}{code}</> : <>{code}{order}</>}</div>
        {/* For the staff: always in reach, however long the order is. */}
        <div style={{ flexShrink:0,marginTop:12,...(wide?{ display:"flex",gap:12,alignItems:"center" }:null) }}>
          <div style={{ flex:1,fontSize:13,color:"#92400e",background:"#fef3c7",borderRadius:"calc(8px * var(--r,1))",padding:"8px 10px",marginBottom:wide?0:10,lineHeight:1.5 }}>⚠️ ກວດເບິ່ງແຈ້ງເຕືອນຂອງທະນາຄານກ່ອນ ແລ້ວຈຶ່ງກົດ "ໄດ້ຮັບເງິນແລ້ວ"</div>
          <div style={{ display:"flex",gap:8,flex:1 }}>
            <button onClick={onCancel} style={{ flex:1,minHeight:48,background:"var(--soft,#f3f4f6)",color:"var(--ink2,#374151)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:600,fontSize:15,cursor:"pointer",fontFamily:"inherit" }}>← ກັບໄປ</button>
            <button onClick={onConfirm} style={{ flex:2,minHeight:48,background:"var(--ok2,#15803d)",color:"#fff",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:15,cursor:"pointer",fontFamily:"inherit" }}>✅ ໄດ້ຮັບເງິນແລ້ວ</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// VOID MODAL
// ============================================================
function VoidModal({ order, shopInfo, onVoid, onClose }) {
  const [reason, setReason] = useState("");
  // The cancelled slip is only printed together with the cancellation itself.
  const go = (print) => { const why = reason.trim(); if (!why) return alert("ກະລຸນາໃສ່ເຫດຜົນ"); onVoid(why, print); };
  const b = (bg, fg) => ({ padding:13,background:bg,color:fg,border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:14 });
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000 }}>
      <div role="dialog" style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",padding:24,maxWidth:400,width:"90%",boxSizing:"border-box" }}>
        <div style={{ fontSize:16,fontWeight:700,marginBottom:4 }}>⚠️ ຍົກເລີກບິນ #{order.id.toUpperCase()}</div>
        <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:14 }}>{fmtDT(order.date)} · {formatKip(billDue(order))}</div>
        <input value={reason} onChange={(e)=>setReason(e.target.value)} placeholder="ເຫດຜົນ: ຈ່າຍຜິດ, ສັ່ງຜິດ..."
          style={{ width:"100%",padding:"12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",fontSize:14,boxSizing:"border-box",marginBottom:12 }} />
        <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
          <button onClick={()=>go(false)} style={b("#dc2626","#fff")}>🚫 ຍົກເລີກບິນ</button>
          <button onClick={()=>go(true)} style={b("#fff7ed","#9a3412")}>🚫 ຍົກເລີກບິນ + 🖨️ ພິມໃບຍົກເລີກ</button>
          <button onClick={onClose} style={b("#f3f4f6","#374151")}>← ບໍ່ຍົກເລີກ</button>
          <div style={{ borderTop:"1px solid var(--line,#e5e7eb)",margin:"4px 0" }} />
          <button onClick={()=>setTimeout(()=>printReceipt(order,shopInfo),50)} style={b("#1a1a2e","#f4d03f")}>🖨️ ພິມບິນເດີມຄືນ (ບໍ່ຍົກເລີກ)</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// SHIFT MODAL
// ============================================================
// Written into a closed shift's notes, so the next opening can be compared with it.
const LEFT_MARK = "ເຫຼືອໃນລິ້ນຊັກ";
const leftAtClose = (sh) => sh && String(sh.notes||"").includes(LEFT_MARK) ? Number(sh.closingCash)||0 : null;
// Amounts that are almost surely a slip of the finger. Every real opening so far
// was a round thousand between 0 and 560,000, so these do not nag in normal use.
const oddCash = (n, type) => n > 0 && (n % 500 !== 0 || n < 10000 || n > (type==="open" ? 600000 : 5000000));

function ShiftModal({ type, currentShift, lastClosed, sales, expenses = [], onSubmit, onCancel }) {
  const closing = type === "close" && !!currentShift;
  const [cash, setCash] = useState("");
  const [notes, setNotes] = useState("");
  const [step, setStep] = useState("count");   // closing: "count" first, then "review"
  const [sure, setSure] = useState(null);      // the odd amount staff said is right
  const [ask, setAsk] = useState(false);
  const [left, setLeft] = useState("");
  const shiftSales = currentShift ? sales.filter(s => !s.voided && s.shiftId === currentShift.id) : [];
  const net = (o) => (o.total||0) - (o.discount||0);
  const byPay = (id) => shiftSales.filter(o => o.payment === id).reduce((a,o) => a + net(o), 0);
  // Only money that physically reached the drawer is counted as expected cash —
  // QR, transfers and the delivery platforms all settle into a bank account.
  const cashIn = PAYMENTS.filter(m => m.toTill).reduce((a,m) => a + byPay(m.id), 0);
  // Cash that left the drawer during the shift. Both kinds reduce what should be
  // in the till; only a spend is a cost, and that distinction lives in the P&L.
  const moves = tillMovesFor(expenses, currentShift?.id);
  const spent = sumMoves(moves, "spend");
  const dropped = sumMoves(moves, "drop");
  const dv = dlvSums(shiftSales);
  const expected = (currentShift?.openingCash||0) + cashIn - spent - dropped + dv.till;
  // Delivery is deliberately absent: the cashier is counting a drawer, and money
  // a platform will wire over next week is only noise at that moment.
  const rows = PAYMENTS.filter(m => !m.toTill && !m.free && !m.fee)
    .map(m => ({ ...m, amt: byPay(m.id) })).filter(r => r.amt > 0);
  // Which bank each transfer landed in — the split the owner reconciles against.
  const banks = BANKS.map(b => ({
    b, amt: shiftSales.filter(o => o.bank === b).reduce((a,o) => a + net(o), 0),
  })).filter(x => x.amt > 0);

  const n = Number(cash) || 0;
  const filled = cash !== "" && n >= 0;
  const diff = n - expected;
  const prevLeft = closing ? null : leftAtClose(lastClosed);
  const odd = oddCash(n, closing ? "close" : "open");
  const differs = !closing && prevLeft != null && n !== prevLeft;
  const zero = !closing && n === 0 && !differs;
  const warn = filled && sure !== n && (odd || differs || zero);
  const guess = odd && n < 1000 ? n * 1000 : null;

  // The first count is kept on this device, so closing the window and coming back
  // with the expected figure does not quietly replace it.
  const saved = closing ? stor.get("firstCount", null) : null;
  const first = saved && saved.id === currentShift.id && saved.expected === expected ? saved.cash : null;
  const next = () => {
    if (!filled) return;
    if (warn) { setAsk(true); return; }
    if (!closing) { onSubmit({ cash:n, notes }); return; }
    if (first == null) stor.set("firstCount", { id:currentShift.id, cash:n, expected });
    setLeft(n === 0 ? "0" : ""); setStep("review");
  };
  const keep = Number(left) || 0;
  const leftOk = left !== "" && keep >= 0 && keep <= n;
  const needWhy = Math.abs(diff) >= 1000;
  const canClose = leftOk && (!needWhy || notes.trim());
  const close = () => {
    if (!canClose) return;
    const take = n - keep;
    const note = [notes.trim(), first != null && first !== n ? `ນັບຄັ້ງທຳອິດ ${formatKip(first)}` : "",
      `ນັບໄດ້ ${formatKip(n)} · ເອົາອອກ ${formatKip(take)} · ${LEFT_MARK} ${formatKip(keep)}`].filter(Boolean).join(" | ");
    stor.set("firstCount", null);
    // Recorded as what stays in the drawer, with the take-out as its own row, so
    // the difference stays counted − expected.
    onSubmit({ cash:keep, take, expected:expected-take, notes:note });
  };

  const inp = { width:"100%",padding:"12px 14px",borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",fontSize:20,fontWeight:700,boxSizing:"border-box" };
  const line = (k, v, st) => <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3,...st }}><span>{k}</span><span>{v}</span></div>;
  const grey = { flex:1,padding:13,background:"var(--soft,#f3f4f6)",color:"var(--ink2,#374151)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:600,fontSize:14,cursor:"pointer" };
  const main = (on, bg, fg) => ({ flex:2,padding:13,background:on?bg:"var(--line,#e5e7eb)",color:on?fg:"var(--faint,#9ca3af)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:15,cursor:on?"pointer":"not-allowed" });

  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:step==="count"?"flex-start":"center",justifyContent:"center",zIndex:1000,padding:12 }}>
      <div role="dialog" style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",padding:22,maxWidth:440,width:"100%",maxHeight:"94vh",overflowY:"auto",boxSizing:"border-box" }}>
        <div style={{ fontSize:20,fontWeight:700,marginBottom:12 }}>
          {closing?"🌙 ປິດກະ":"🌅 ເປີດກະ"}
          {closing&&<span style={{ fontSize:13,fontWeight:600,color:"var(--mute,#6b7280)",marginLeft:8 }}>{step==="count"?"1/2 ນັບເງິນ":"2/2 ກວດ ແລະ ປິດ"}</span>}
        </div>

        {step==="count" && (<>
          <div style={{ fontSize:14,color:"var(--ink2,#374151)",marginBottom:6 }}>{closing?"ນັບເງິນສົດທັງໝົດໃນລິ້ນຊັກ ແລ້ວໃສ່ຈຳນວນ (₭)":"ນັບເງິນສົດເລີ່ມໃນລິ້ນຊັກ (₭)"}</div>
          <input type="number" inputMode="numeric" value={cash} onChange={e=>{setCash(e.target.value);setAsk(false);}} onKeyDown={e=>{ if(e.key==="Enter") next(); }} autoFocus placeholder="0" style={inp} />
          <div style={{ fontSize:15,fontWeight:700,color:filled?"var(--ink,#1a1a2e)":"var(--faint,#9ca3af)",margin:"6px 2px 12px" }}>= {filled?formatKip(n):"—"}</div>
          {closing && <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:14 }}>ຍອດທີ່ລະບົບຄາດໄວ້ ຈະສະແດງຫຼັງຈາກໃສ່ຈຳນວນທີ່ນັບ</div>}
          {!closing && <textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} placeholder="ໝາຍເຫດ..." style={{ width:"100%",padding:10,borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:13,boxSizing:"border-box",resize:"none",marginBottom:14 }} />}
          {ask && warn && (
            <div role="alert" style={{ background:"#fff7ed",border:"1px solid #fdba74",borderRadius:"calc(10px * var(--r,1))",padding:12,marginBottom:14 }}>
              <div style={{ fontSize:14,fontWeight:700,color:"#9a3412",marginBottom:4 }}>⚠️ {formatKip(n)} ຖືກແລ້ວບໍ?</div>
              <div style={{ fontSize:13,color:"#9a3412",marginBottom:10 }}>{differs?`ກະກ່ອນເຫຼືອເງິນໄວ້ ${formatKip(prevLeft)}`:zero?"ບໍ່ມີເງິນເລີ່ມໃນລິ້ນຊັກ":"ຈຳນວນນີ້ຜິດປົກກະຕິ ກະລຸນາກວດເລກສູນ"}</div>
              <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
                {guess && <button onClick={()=>{setCash(String(guess));setAsk(false);}} style={{ ...main(true,"#16a34a","#fff"),flex:"1 1 140px" }}>ແກ້ເປັນ {formatKip(guess)}</button>}
                <button onClick={()=>{setSure(n);setAsk(false);}} style={{ ...grey,background:"var(--card,#fff)",border:"1px solid #fdba74",flex:"1 1 140px" }}>ຖືກແລ້ວ {formatKip(n)}</button>
              </div>
            </div>
          )}
          <div style={{ display:"flex",gap:8 }}>
            <button onClick={onCancel} style={grey}>ຍົກເລີກ</button>
            <button onClick={next} disabled={!filled||ask} style={closing?main(filled&&!ask,"#1a1a2e","#f4d03f"):main(filled&&!ask,"#16a34a","#fff")}>{closing?"ຕໍ່ໄປ →":"✅ ເປີດກະ"}</button>
          </div>
        </>)}

        {step==="review" && (<>
          <div style={{ background:diff===0?"#f0fdf4":diff<0?"#fef2f2":"#fffbeb",border:`1px solid ${diff===0?"#86efac":diff<0?"#fca5a5":"#fcd34d"}`,borderRadius:"calc(10px * var(--r,1))",padding:12,marginBottom:10 }}>
            {line("ນັບໄດ້", formatKip(n), { fontSize:14,fontWeight:700 })}
            {line("ຄາດວ່າ", formatKip(expected), { fontSize:14 })}
            <div style={{ fontSize:17,fontWeight:700,marginTop:4,color:diff===0?"var(--ok2,#15803d)":diff<0?"#b91c1c":"#b45309" }}>{diff===0?"✅ ກົງກັນ":diff<0?`ຂາດ ${formatKip(-diff)}`:`ເກີນ ${formatKip(diff)}`}</div>
          </div>
          <div style={{ background:"var(--panel,#f9f6f0)",padding:12,borderRadius:"calc(10px * var(--r,1))",marginBottom:12,fontSize:13 }}>
            {line("ເງິນເລີ່ມ", formatKip(currentShift.openingCash))}
            {line("+ 💵 ເງິນສົດ", formatKip(cashIn), { color:"var(--ok2,#15803d)" })}
            {spent>0 && line("− 💸 ຈ່າຍອອກ", formatKip(spent), { color:"var(--bad,#dc2626)" })}
            {dropped>0 && line("− 🏦 ເກັບເງິນ", formatKip(dropped), { color:"#2563eb" })}
            <DeliveryLines d={dv} fmt={formatKip} />
            {rows.map(r => <div key={r.id}>{line(`${r.icon} ${r.full}`, formatKip(r.amt), { color:r.tint,borderTop:"1px solid var(--line,#e5e7eb)",paddingTop:5,marginTop:5 })}</div>)}
            {banks.map(x => <div key={x.b}>{line(`└ ${x.b}`, formatKip(x.amt), { paddingLeft:10,fontSize:12,color:"var(--mute,#6b7280)" })}</div>)}
          </div>
          {needWhy && (<>
            <div style={{ fontSize:13,fontWeight:700,color:"#b91c1c",marginBottom:4 }}>{diff<0?"ຂາດຍ້ອນຫຍັງ?":"ເກີນຍ້ອນຫຍັງ?"} (ຕ້ອງໃສ່)</div>
          </>)}
          <textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={needWhy?2:1} placeholder={needWhy?"ບໍ່ຮູ້ ກໍໃສ່ວ່າ ບໍ່ຮູ້":"ໝາຍເຫດ..."}
            style={{ width:"100%",padding:10,borderRadius:"calc(10px * var(--r,1))",border:`1px solid ${needWhy&&!notes.trim()?"#fca5a5":"var(--line,#e5e7eb)"}`,fontSize:13,boxSizing:"border-box",resize:"none",marginBottom:10 }} />
          {n>0 && (
            <div style={{ border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(10px * var(--r,1))",padding:12,marginBottom:14 }}>
              <div style={{ fontSize:13,fontWeight:700,marginBottom:6 }}>ເຫຼືອເງິນໄວ້ໃນລິ້ນຊັກເທົ່າໃດ? (₭)</div>
              <input aria-label="left" type="number" inputMode="numeric" value={left} onChange={e=>setLeft(e.target.value)} placeholder="150000" style={{ ...inp,fontSize:18,padding:"10px 12px" }} />
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginTop:8,fontSize:14,fontWeight:700 }}>
                <span style={{ color:left!==""&&!leftOk?"#b91c1c":"#2563eb" }}>{left===""?"🏦 ເອົາອອກ —":leftOk?`🏦 ເອົາອອກ ${formatKip(n-keep)}`:"ຫຼາຍກວ່າເງິນທີ່ນັບໄດ້"}</span>
                <button onClick={()=>setLeft(String(n))} style={{ padding:"8px 12px",background:"var(--soft,#f3f4f6)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontSize:13,fontWeight:600,cursor:"pointer" }}>ບໍ່ເອົາອອກ</button>
              </div>
              {leftOk&&oddCash(keep,"open")&&keep<n&&<div style={{ fontSize:13,color:"#9a3412",marginTop:6 }}>⚠️ ເຫຼືອ {formatKip(keep)} ຖືກແລ້ວບໍ? ກວດເລກສູນ</div>}
            </div>
          )}
          <div style={{ display:"flex",gap:8 }}>
            <button onClick={()=>setStep("count")} style={grey}>↺ ນັບຄືນ</button>
            <button onClick={close} disabled={!canClose} style={main(canClose,"#1a1a2e","#f4d03f")}>🔒 ປິດກະ</button>
          </div>
        </>)}
      </div>
    </div>
  );
}

// ============================================================
// PARK ORDER NAME MODAL
// ============================================================
function ParkModal({ onConfirm, onCancel }) {
  const [name, setName] = useState("");
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000 }}>
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",padding:24,maxWidth:360,width:"90%" }}>
        <div style={{ fontSize:18,fontWeight:700,marginBottom:4 }}>📋 ພັກໃບສັ່ງ / Park Order</div>
        <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:14 }}>ບັນທຶກໄວ້ ແລະ ສືບຕໍ່ສັ່ງລາຍຄົນຕໍ່ໄປ</div>
        <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຊື່/ໂຕະ/ໝາຍເຫດ</div>
        <input value={name} onChange={e=>setName(e.target.value)} autoFocus placeholder="ເຊັ່ນ: ໂຕະ 3, ນ້ອງ A, John..."
          style={{ width:"100%",padding:"12px 14px",borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:15,boxSizing:"border-box",marginBottom:14 }} />
        <div style={{ display:"flex",gap:8 }}>
          <button onClick={onCancel} style={{ flex:1,padding:12,background:"var(--soft,#f3f4f6)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:600,cursor:"pointer" }}>ຍົກເລີກ</button>
          <button onClick={()=>onConfirm(name || `ໂຕະ ${Date.now()%100}`)} style={{ flex:2,padding:12,background:"var(--warn,#ea580c)",color:"#fff",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>📋 ພັກໄວ້</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// POS VIEW with parked orders & add-ons
// ============================================================
function POSView({ menu, categories, addons, onSale, onUpdateSale, currentShift, cashier, qrImage, shopInfo, parkedOrders, setParkedOrders, mode, feeCfg, onOpenShift, orders }) {
  const isMobile = mode === "phone";
  const { look, setLook } = useContext(Look);
  const plain = look === "classic", pro = look === "pro";
  // In-progress order ("order log") is persisted to localStorage so it survives
  // switching to another tab/module and accidental page refreshes.
  const draft = stor.get("orderDraft", {});
  const [cat, setCat] = useState(categories[0]?.id || "bakery");
  const [cart, setCart] = useState(draft.cart || []);
  const [group, setGroup] = useState("all"); // second-row chip inside a grouped category
  const [search, setSearch] = useState("");
  const [payPick, setPayment] = useState(null);  // null until the cashier picks one
  const payChoices = payOptions(cart);
  // A pick made before the order changed price list no longer counts.
  const payment = payChoices.some(p => p.id === payPick) ? payPick : suggestPay(cart);
  const [bank, setBank] = useState(BANKS[0]);   // which account a transfer landed in
  const [received, setReceived] = useState("");
  const [discount, setDiscount] = useState(draft.discount || 0);
  const [note, setNote] = useState(draft.note || "");
  const [dlv, setDlv] = useState({ ...NO_DLV, ...draft.dlv }); // delivery cost: amount, who the customer pays, how the driver gets it
  const [receipt, setReceipt] = useState(null);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [focReason, setFocReason] = useState("");
  const [showExtras, setShowExtras] = useState(false); // discount + note fields in checkout
  const [addonItem, setAddonItem] = useState(null);
  const [customItem, setCustomItem] = useState(null); // "new", or the cart line being edited
  const [parkedId, setParkedId] = useState(draft.parkedId || null); // resumed parked order id
  const [parkedName, setParkedName] = useState(draft.parkedName || "");
  const [showParkModal, setShowParkModal] = useState(false);
  const [showParkedList, setShowParkedList] = useState(false);
  const [showCartMobile, setShowCartMobile] = useState(false); // Mobile cart modal state

  // Menu grid density (bigger card = fewer per row, larger photo). Persisted.
  const MENU_SIZES = [120, 148, 172, 202, 236]; // min card width (px)
  const [sizeIdx, setSizeIdx] = useState(() => {
    const v = stor.get("menuSizeIdx", 1);
    return Math.max(0, Math.min(MENU_SIZES.length - 1, v));
  });
  const setIdx = (i) => { const n = Math.max(0, Math.min(MENU_SIZES.length - 1, i)); setSizeIdx(n); stor.set("menuSizeIdx", n); };
  const cardMin = MENU_SIZES[sizeIdx];
  const imgH = Math.round(cardMin * 0.74); // photo height scales with the card
  // Menu text size, independent of card size — the default was fixed at 12px, too
  // small to read at a glance on the tablet. Persisted per device.
  const TEXT_SCALES = [0.9, 1, 1.15, 1.3, 1.5];
  const [txtIdx, setTxtIdx] = useState(() => {
    const v = stor.get("menuTextIdx", 1);
    return Math.max(0, Math.min(TEXT_SCALES.length - 1, v));
  });
  const setTxt = (i) => { const n = Math.max(0, Math.min(TEXT_SCALES.length - 1, i)); setTxtIdx(n); stor.set("menuTextIdx", n); };
  const tScale = TEXT_SCALES[txtIdx];
  const fs = (px) => Math.round(px * tScale);

  useEffect(() => { if (!cat.startsWith("__") && !categories.find(c=>c.id===cat)) setCat(categories[0]?.id); }, [categories]);

  // Persist the in-progress order so it isn't lost on tab switch or refresh.
  useEffect(() => {
    stor.set("orderDraft", { cart, discount, note, dlv, parkedId, parkedName });
  }, [cart, discount, note, dlv, parkedId, parkedName]);

  const pickCat = (id) => { setCat(id); setGroup("all"); setSearch(""); setShowMore(MORE_CATS.includes(id)); };
  const channel = channelOf(cat);
  const pickChannel = (c) => pickCat(c.cats ? c.cats[0] : categories[0]?.id || "bakery");
  const [showMore, setShowMore] = useState(false);   // the rarely used shop tabs
  const [showOrders, setShowOrders] = useState(false); // customer orders instead of the menu
  const moreEnd = useRef(null);                      // bring the opened tabs into view, once
  useEffect(() => { if (showMore) moreEnd.current?.scrollIntoView({ inline:"end",block:"nearest" }); }, [showMore]);
  const [mixItem, setMixItem] = useState(null);      // item refused because its price list differs
  const [showSizes, setShowSizes] = useState(false); // text + photo size, rarely changed
  const sellable = menu.filter(m => !m.hidden);   // paused items stay in admin and history only
  const q = search.trim().toLowerCase();
  const matchSearch = (m) => q==="" || (m.name||"").toLowerCase().includes(q) || (m.nameLao||"").toLowerCase().includes(q);
  // A search from any counter tab looks through every counter tab, so the cashier does
  // not need to know where an item lives. App and promo tabs hold the same items at
  // other prices, so a search there stays inside the tab.
  const isCounter = (id) => !PRICED_ELSEWHERE.includes(id);
  const searchAll = q!=="" && isCounter(cat);
  const inTab = sellable.filter(m => searchAll ? isCounter(m.cat)
    : q!=="" && channel.cats ? channel.cats.includes(m.cat)
    : cat==="__popular__" ? m.popular : cat==="__drinks__" ? COUNTER_DRINKS.includes(m.cat) : m.cat===cat);
  const groupOf = cat==="__drinks__" ? (m) => m.cat : menuGroup;
  const groups = !q && cat==="__drinks__" ? categories.filter(c => COUNTER_DRINKS.includes(c.id) && inTab.some(m => m.cat===c.id))
    : !q && GROUPED_CATEGORIES.includes(cat)
    ? MENU_GROUPS.map(g => ({ ...g, n: inTab.filter(m => menuGroup(m)===g.id).length })).filter(g => g.n > 0) : [];
  const activeGroup = groups.some(g => g.id===group) ? group : "all";
  const filtered = inTab
    .filter(m => matchSearch(m) && (activeGroup==="all" || groupOf(m)===activeGroup))
    // best-sellers (🔥 ຂາຍດີ) float to the top within any view
    .sort((a,b) => (b.popular?1:0) - (a.popular?1:0));
  const popularCount = sellable.filter(m => m.popular).length;
  const tabs = channel.cats
    ? channel.cats.map((id,i) => ({ id, label:["🥐 ເຂົ້າໜົມ","☕ ເຄື່ອງດື່ມ"][i] })).filter(t => categories.some(c => c.id===t.id))
    : categories.filter(c => channelOf(c.id).id==="shop" && (!COUNTER_DRINKS.includes(c.id) || c.id===categories.find(x => COUNTER_DRINKS.includes(x.id)).id))
        .map(c => COUNTER_DRINKS.includes(c.id) ? { id:"__drinks__", label:"☕ ເຄື່ອງດື່ມ" } : c);

  // One order, one price list: app prices and shop prices must not share a bill.
  // Custom lines carry their own price, so they fit any order.
  const cartChannel = (c => c && channelOf(c.cat))(cart.find(i => !i.custom));
  const onMenuClick = (item) => {
    if (cartChannel && cartChannel.id !== channelOf(item.cat).id) { setMixItem(item); return; }
    // All drinks → show modal (sweetness level, plus add-ons for coffee/matcha)
    if (DRINK_CATEGORIES.includes(item.cat)) {
      setAddonItem(item);
    } else {
      addToCart(item, []);
    }
  };

  const addToCart = (item, selectedAddons, sweetness) => {
    // Drop the menu photo (base64, up to ~1MB) — it must NOT be copied into the sale
    // record, or every bill balloons to hundreds of KB and sync/history breaks.
    const { image, ...lean } = item;
    const newItem = { ...lean, addons: selectedAddons, ...(sweetness ? { sweetness } : {}) };
    const key = cartKey(newItem);
    setCart(prev => {
      const ex = prev.find(c => cartKey(c) === key);
      if (ex) return prev.map(c => cartKey(c) === key ? { ...c, qty: c.qty + 1 } : c);
      return [...prev, { ...newItem, qty: 1 }];
    });
  };

  const saveCustom = (it) => {
    setCart(prev => prev.some(c => c.id === it.id) ? prev.map(c => c.id === it.id ? it : c) : [...prev, it]);
    setCustomItem(null);
  };
  // Tapping a custom line reopens it: −/＋ alone would mean 160 taps to undo a typo.
  const editProps = (item) => item.custom ? { onClick: () => setCustomItem(item), role: "button", title: "ແກ້ໄຂ / edit" } : {};

  const updateQty = (key, d) => setCart(prev => prev.map(c => cartKey(c)===key ? {...c, qty: Math.max(0, c.qty+d)} : c).filter(c => c.qty > 0));

  const subtotal = cart.reduce((s,c) => s + itemPrice(c) * c.qty, 0);
  const total = Math.max(0, subtotal - discount);
  const pay = payInfo(payment);
  // Delivery cost: only on a paid shop bill. An app brings its own rider, and a free bill has nothing to add it to.
  const canDeliver = !pay.fee && !pay.free;
  const dFee = canDeliver && dlv.on ? Number(dlv.fee) || 0 : 0;
  const shopFee = dlv.to==="shop" ? dFee : 0;
  const dlvBad = dFee > 0 && (!dlv.to || dFee < 1000);
  const due = total + shopFee;   // what the customer pays now; `total` stays the sale
  const change = payment==="cash" && received ? Number(received) - due : 0;
  // A delivery platform keeps a cut of the bill: the customer still pays the full
  // total, and the shop banks the remainder when the platform settles.
  const fees = { ...FEE_CFG_DEFAULT, ...(feeCfg||{}) };
  const feePct = pay.fee ? (Number(fees[payment]) || 0) : null;
  const feeAmt = feePct ? Math.round(total * feePct / 100) : 0;
  const payout = total - feeAmt;

  const clearCart = () => {
    setCart([]); setDiscount(0); setDlv(NO_DLV); setReceived(""); setNote(""); setFocReason("");
    setShowCheckout(false); setShowQR(false); setParkedId(null); setParkedName("");
    setPayment(null); setBank(BANKS[0]); setShowExtras(false); setShowCartMobile(false);
  };

  // Clearing is one tap beside "park", so offer the order back for a few seconds.
  const [undo, setUndo] = useState(null);
  const clearWithUndo = () => {
    setUndo({ cart, discount, note, dlv, parkedId, parkedName });
    clearCart();
  };
  const undoClear = () => {
    const parkedStill = parkedOrders.some(p => p.id === undo.parkedId) || String(undo.parkedId||"").startsWith(ORDER_TAG);
    setCart(undo.cart); setDiscount(undo.discount); setNote(undo.note); setDlv(undo.dlv);
    setParkedId(parkedStill ? undo.parkedId : null); setParkedName(parkedStill ? undo.parkedName : "");
    setUndo(null);
  };
  useEffect(() => {
    if (!undo) return;
    if (cart.length > 0) { setUndo(null); return; }   // a new order has started
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo, cart]);

  // The payment chooser and the extra field each method needs are identical in the
  // desktop panel and the mobile sheet. They are plain functions called inline —
  // NOT components — so React reuses the same elements between renders and the
  // inputs inside never lose focus mid-typing.
  const payPicker = () => (
    <div style={{ display:"grid",gridTemplateColumns:`repeat(${payChoices.length},1fr)`,gap:6,marginBottom:10 }}>
      {payChoices.map(o => (
        <button key={o.id} onClick={()=>setPayment(o.id)} style={{
          padding:"8px 4px",minHeight:48,borderRadius:"calc(8px * var(--r,1))",border:payment===o.id?"2px solid var(--bar,#1a1a2e)":"1px solid var(--line,#e5e7eb)",
          background:payment===o.id?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:payment===o.id?"var(--gold,#f4d03f)":"var(--ink2,#374151)",
          fontWeight:payment===o.id?700:500,cursor:"pointer",fontSize:12,lineHeight:1.25
        }}><div style={{ fontSize:16 }}><Ico n={o.id} e={o.icon} /></div>{o.lao}</button>
      ))}
    </div>
  );

  const payExtra = () => (<>
    {payment==="cash" && (
      <div style={{ marginBottom:10 }}>
        <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຮັບເງິນ (₭)</div>
        <input type="number" placeholder="ໃສ່ຈຳນວນ" value={received} onChange={e=>setReceived(e.target.value)}
          style={{ width:"100%",padding:"8px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:14,boxSizing:"border-box" }} />
        <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(70px,1fr))",gap:6,marginTop:6 }}>
          {[["ພໍດີ", due], ...cashChoices(due).map(v => [v.toLocaleString("en-US"), v])].map(([label,v]) => {
            const on = received !== "" && Number(received) === v;
            return (
              <button key={label} onClick={()=>setReceived(String(v))} style={{
                minHeight:44,padding:"4px 2px",borderRadius:"calc(8px * var(--r,1))",border:on?"2px solid var(--bar,#1a1a2e)":"1px solid var(--line2,#d1d5db)",
                background:on?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:on?"var(--gold,#f4d03f)":"var(--ink,#1a1a2e)",fontWeight:700,fontSize:13,cursor:"pointer",fontFamily:"inherit"
              }}>{label}</button>
            );
          })}
        </div>
        {received && <div style={{ fontSize:15,marginTop:6,color:"var(--ok2,#15803d)",fontWeight:700 }}>ທອນ: {formatKip(Math.max(0,change))}</div>}
      </div>
    )}
    {pay.bank && (
      <div style={{ marginBottom:10 }}>
        <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>ເຂົ້າບັນຊີ / Bank</div>
        <div style={{ display:"grid",gridTemplateColumns:`repeat(${BANKS.length},1fr)`,gap:6 }}>
          {BANKS.map(b => (
            <button key={b} onClick={()=>setBank(b)} style={{
              padding:"9px 4px",borderRadius:"calc(8px * var(--r,1))",border:bank===b?"2px solid #2563eb":"1px solid var(--line,#e5e7eb)",
              background:bank===b?"#dbeafe":"var(--card,#fff)",color:bank===b?"#1d4ed8":"var(--ink2,#374151)",
              fontWeight:bank===b?700:500,cursor:"pointer",fontSize:13
            }}>🏦 {b}</button>
          ))}
        </div>
        {BANK_QR[bank] && due > 0 && (
          <button onClick={()=>setShowQR(true)} disabled={dlvBad} style={{ opacity:dlvBad?0.5:1,width:"100%",minHeight:48,marginTop:6,borderRadius:"calc(8px * var(--r,1))",border:"2px solid #2563eb",background:"var(--card,#fff)",color:"#1d4ed8",fontWeight:700,fontSize:14,cursor:"pointer",fontFamily:"inherit" }}>📲 ສະແດງ QR · {formatKip(due)}</button>
        )}
      </div>
    )}
    {pay.fee && (
      <div style={{ background:pay.bg,border:`1px solid ${pay.tint}55`,borderRadius:"calc(8px * var(--r,1))",padding:10,marginBottom:10,fontSize:12 }}>
        <div style={{ fontWeight:700,color:pay.tint,marginBottom:5 }}>{pay.icon} {pay.full} — ຄ່າຄອມ {feePct}%</div>
        <div style={{ display:"flex",justifyContent:"space-between",marginBottom:2 }}><span>ລູກຄ້າຈ່າຍ</span><span>{formatKip(total)}</span></div>
        <div style={{ display:"flex",justifyContent:"space-between",marginBottom:4,color:"#b91c1c" }}><span>− ຄ່າຄອມ {feePct}%</span><span>{formatKip(feeAmt)}</span></div>
        <div style={{ display:"flex",justifyContent:"space-between",fontWeight:700,borderTop:`1px solid ${pay.tint}55`,paddingTop:4 }}>
          <span>ຮ້ານຈະໄດ້ຮັບ</span><span>{formatKip(payout)}</span>
        </div>
        <div style={{ marginTop:5,color:"var(--mute,#6b7280)" }}>ບໍ່ເຂົ້າເງິນສົດໃນກະ — ຈະໂອນໃຫ້ພາຍຫຼັງ</div>
      </div>
    )}
    {pay.free && (
      <div style={{ background:"#dcfce7",border:"1px solid #86efac",borderRadius:"calc(8px * var(--r,1))",padding:10,marginBottom:10,fontSize:12 }}>
        🎁 <b>FOC</b> — ບັນທຶກເປັນ 0 ₭<br/>
        <input value={focReason} onChange={e=>setFocReason(e.target.value)} placeholder="ເຫດຜົນ (ບໍ່ບັງຄັບ)"
          style={{ width:"100%",padding:"6px 8px",marginTop:6,borderRadius:"calc(6px * var(--r,1))",border:"1px solid #86efac",fontSize:12,boxSizing:"border-box" }} />
      </div>
    )}
  </>);

  // Cart lines, the totals row and the checkout form are the same in the sidebar and
  // the phone sheet. Like payPicker, plain functions called inline, NOT components.
  const qtyBtn = { width:44,height:44,minWidth:44,borderRadius:"50%",cursor:"pointer",fontWeight:700,padding:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,lineHeight:1 };
  const cartLines = () => cart.length===0
    ? <div style={{ textAlign:"center",padding:40,color:"var(--mute,#6b7280)" }}><div style={{ fontSize:40 }}><Ico n="cart" e="🧺" s={40} /></div><div style={{ marginTop:8,fontSize:13 }}>ຍັງບໍ່ມີລາຍການ</div></div>
    : cart.map(item => {
      const key = cartKey(item);
      const lp = itemPrice(item);
      return (
        <div key={key} style={{ padding:"6px 0",borderBottom:"1px solid var(--soft,#f3f4f6)" }}>
          <div style={{ display:"flex",justifyContent:"space-between",gap:8 }}>
            <div {...editProps(item)} style={{ flex:1,minWidth:0,fontSize:14,fontWeight:600,lineHeight:1.35,overflowWrap:"anywhere",cursor:item.custom?"pointer":"default" }}>{plain?`${item.emoji} ${item.name}`:pro&&item.nameLao&&!item.custom?<>{item.nameLao} <span style={{ fontSize:13,fontWeight:500,color:"var(--mute,#6b7280)" }}>{item.name}</span></>:item.name}{item.custom && " ✏️"}</div>
            <div style={{ fontSize:14,fontWeight:700,whiteSpace:"nowrap" }}>{formatKip(lp*item.qty)}</div>
          </div>
          <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",gap:8 }}>
            <div {...editProps(item)} style={{ flex:1,minWidth:0,cursor:item.custom?"pointer":"default" }}>
              {item.custom && item.nameLao && <div style={{ fontSize:12,color:"var(--mute,#6b7280)",overflowWrap:"anywhere" }}>{item.nameLao}</div>}
              <div style={{ fontSize:12,color:"var(--price,#7c3aed)",fontWeight:600 }}>{formatKip(lp)}</div>
              {item.sweetness && <div style={{ fontSize:12,color:"var(--ok2,#15803d)" }}>{sweetLabel(item.sweetness)}</div>}
              {(item.addons || []).map(a => (
                <div key={a.id} style={{ fontSize:12,color:"var(--price,#7c3aed)" }}>+ {a.nameLao} <span style={{ color:"var(--mute,#6b7280)" }}>({formatKip(a.price)})</span></div>
              ))}
            </div>
            <div style={{ display:"flex",alignItems:"center",gap:4 }}>
              <button aria-label="ຫຼຸດ / less" onClick={()=>updateQty(key,-1)} style={{ ...qtyBtn,border:"1px solid var(--line2,#d1d5db)",background:"var(--softer,#f9fafb)",color:"var(--ink,#1a1a2e)" }}>−</button>
              <span style={{ fontSize:16,fontWeight:700,minWidth:26,textAlign:"center" }}>{item.qty}</span>
              <button aria-label="ເພີ່ມ / more" onClick={()=>updateQty(key,1)} style={{ ...qtyBtn,border:"none",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)" }}>+</button>
            </div>
          </div>
        </div>
      );
    });

  // Who the customer pays decides the amount to collect, so it has to be chosen.
  const dPick = (on) => ({ minHeight:48,padding:"5px 6px",borderRadius:"calc(8px * var(--r,1))",border:on?"2px solid var(--bar,#1a1a2e)":"1px solid var(--line2,#d1d5db)",background:on?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:on?"var(--gold,#f4d03f)":"var(--ink,#1a1a2e)",fontWeight:700,fontSize:13,lineHeight:1.3,cursor:"pointer",fontFamily:"inherit" });
  const dGrid = (opts, cur, pick) => <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:6 }}>{opts.map(([id,t,sub]) => <button key={id} type="button" aria-pressed={cur===id} onClick={()=>pick(id)} style={dPick(cur===id)}>{t}{sub && <div style={{ fontSize:12,fontWeight:500 }}>{sub}</div>}</button>)}</div>;
  const dLab = (t) => <div style={{ fontSize:13,fontWeight:600,color:"var(--ink2,#374151)",margin:"8px 0 4px" }}>{t}</div>;
  const deliveryBox = () => (
    <div data-dlv="box" style={{ background:"var(--card,#fff)",border:"1px solid var(--line2,#d1d5db)",borderRadius:"calc(10px * var(--r,1))",padding:10,marginBottom:8 }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",gap:8 }}>
        <span style={{ fontSize:14,fontWeight:700 }}>🛵 ຄ່າຈັດສົ່ງ (₭)</span>
        <button type="button" onClick={()=>setDlv(NO_DLV)} style={{ minHeight:40,padding:"0 10px",border:"none",background:"transparent",color:"var(--bad,#dc2626)",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit" }}>ເອົາອອກ</button>
      </div>
      <input aria-label="delivery cost" inputMode="numeric" value={dlv.fee?Number(dlv.fee).toLocaleString("en-US"):""} onChange={e=>setDlv({ ...dlv,fee:e.target.value.replace(/\D/g,"").replace(/^0+/,"").slice(0,8) })} placeholder="ໃສ່ຈຳນວນ"
        style={{ width:"100%",padding:"9px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",fontSize:16,fontWeight:700,boxSizing:"border-box" }} />
      <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:6,marginTop:6 }}>
        {["20000","25000","30000","40000"].map(v => <button key={v} type="button" aria-pressed={dlv.fee===v} onClick={()=>setDlv({ ...dlv,fee:v })} style={{ ...dPick(dlv.fee===v),minHeight:44,padding:"4px 2px" }}>{Number(v).toLocaleString("en-US")}</button>)}
      </div>
      {dFee>0 && dFee<1000 && <div role="alert" style={{ fontSize:13,fontWeight:600,color:"var(--bad,#dc2626)",marginTop:6 }}>ຕ່ຳກວ່າ 1,000 ₭ — ລືມໃສ່ສູນບໍ?</div>}
      {dFee>0 && <>
        {dLab("ລູກຄ້າຈ່າຍຄ່າສົ່ງໃຫ້ໃຜ?")}
        {dGrid([["shop","ຈ່າຍກັບຮ້ານ","ບວກໃສ່ຍອດທີ່ຈ່າຍ"],["driver","ຈ່າຍກັບຄົນສົ່ງ","ບໍ່ບວກໃສ່ຍອດ"]], dlv.to, to=>setDlv({ ...dlv,to }))}
        {!dlv.to && <div role="alert" style={{ fontSize:13,fontWeight:600,color:"var(--bad,#dc2626)",marginTop:6 }}>ເລືອກກ່ອນ ຈຶ່ງຢືນຢັນໄດ້</div>}
      </>}
      {shopFee>0 && <>
        {dLab("ຮ້ານເອົາເງິນໃຫ້ຄົນສົ່ງແນວໃດ?")}
        {dGrid([["till","ເງິນສົດຈາກກະ"],["bank","ໂອນ"]], dlv.via, via=>setDlv({ ...dlv,via }))}
        <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginTop:6,lineHeight:1.5 }}>ບໍ່ນັບເປັນຍອດຂາຍ. ລະບົບຄິດໄລ່ໃນກະໃຫ້ແລ້ວ — ຢ່າບັນທຶກເປັນ ຈ່າຍອອກ ອີກ.</div>
      </>}
    </div>
  );

  const cashShort = payment==="cash" && (received==="" || Number(received)<due);
  const addBtn = (t, onClick) => <button onClick={onClick} style={{ flex:1,width:"100%",minHeight:44,padding:"8px 4px",background:"transparent",color:"var(--ink2,#374151)",border:"1px dashed var(--faint,#9ca3af)",borderRadius:"calc(8px * var(--r,1))",fontSize:13,fontWeight:600,cursor:"pointer",marginBottom:8,fontFamily:"inherit" }}>{t}</button>;
  const extrasOpen = showExtras || discount > 0 || note !== "";
  const cartFooter = () => (<>
    {cart.length>0 && !showCheckout && (
      <div style={{ padding:"10px 14px",borderTop:"1px solid var(--soft,#f3f4f6)" }}>
        <div style={{ display:"flex",justifyContent:"space-between",marginBottom:8 }}>
          <span style={{ color:"var(--mute,#6b7280)",fontSize:14 }}>ລວມ</span>
          <span style={{ fontWeight:700,fontSize:16 }}>{formatKip(subtotal)}</span>
        </div>
        <button onClick={()=>setShowCheckout(true)} style={{ width:"100%",padding:13,minHeight:pro?64:undefined,background:"var(--cta,#f4d03f)",color:"var(--cta-ink,#1a1a2e)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:pro?20:15,cursor:"pointer" }}>{pro?`ຊຳລະ ${formatKip(subtotal)}`:"ຊຳລະ →"}</button>
        <div style={{ display:"flex",gap:6,marginTop:6 }}>
          <button onClick={()=>setShowParkModal(true)} style={{ flex:1,padding:8,background:"var(--warn,#ea580c)",color:"#fff",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:600,fontSize:12,minHeight:plain?undefined:44,cursor:"pointer" }}><Lab n="park" t="📋 ພັກໄວ້" /></button>
          <button onClick={clearWithUndo} style={{ flex:1,padding:8,background:"transparent",color:"var(--bad,#dc2626)",border:"1px solid #fee2e2",borderRadius:"calc(8px * var(--r,1))",fontSize:12,minHeight:plain?undefined:44,cursor:"pointer" }}><Lab n="trash" t="✕ ລ້າງ" /></button>
        </div>
      </div>
    )}
    {showCheckout && (
      <div style={{ padding:"12px 14px 8px",borderTop:"2px solid var(--bar,#1a1a2e)",background:"var(--panel,#f9f6f0)",overflowY:"auto",flexShrink:0,maxHeight:isMobile?"65vh":"72%" }}>
        {payPicker()}
        {payExtra()}
        {canDeliver && dlv.on && deliveryBox()}
        {extrasOpen ? (<>
          {canDeliver && !dlv.on && addBtn("＋ ຄ່າຈັດສົ່ງ", ()=>setDlv({ ...NO_DLV,on:true }))}
          <input type="number" placeholder="ສ່ວນຫຼຸດ (₭)" value={discount||""} onChange={e=>setDiscount(Number(e.target.value))}
            style={{ width:"100%",padding:"8px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:14,marginBottom:6,boxSizing:"border-box" }} />
          <input placeholder="ໝາຍເຫດ..." value={note} onChange={e=>setNote(e.target.value)}
            style={{ width:"100%",padding:"8px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:14,marginBottom:8,boxSizing:"border-box" }} />
        </>) : (
          <div style={{ display:"flex",gap:6 }}>
            {canDeliver && !dlv.on && addBtn("＋ ຄ່າຈັດສົ່ງ", ()=>setDlv({ ...NO_DLV,on:true }))}
            {addBtn("＋ ສ່ວນຫຼຸດ / ໝາຍເຫດ", ()=>setShowExtras(true))}
          </div>
        )}
        {shopFee>0 && <div data-dlv="sum" style={{ display:"flex",justifyContent:"space-between",gap:8,fontSize:13,color:"var(--mute,#6b7280)",marginBottom:3 }}><span>ສິນຄ້າ {formatKip(total)}</span><span>+ ຄ່າສົ່ງ {formatKip(shopFee)}</span></div>}
        <div style={{ display:"flex",justifyContent:"space-between",fontWeight:700,fontSize:18,marginBottom:8 }}>
          <span>ທັງໝົດ</span>
          <span style={{ color:pay.free?"var(--ok,#16a34a)":"var(--price,#7c3aed)" }}>{pay.free?"FOC ★":formatKip(due)}</span>
        </div>
        {/* The button names the method: transfer is pre-selected, so a cash sale must be easy to spot. */}
        <button onClick={checkout} disabled={cashShort||dlvBad}
          style={{ width:"100%",padding:13,background:"var(--ok2,#15803d)",color:"#fff",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:15,cursor:"pointer",opacity:cashShort||dlvBad?0.5:1 }}>
          {pay.free?"🎁 ຢືນຢັນ FOC":`✅ ຢືນຢັນ · ${pay.icon} ${pay.lao}${pay.bank?` ${bank}`:""}`}
        </button>
        <button onClick={()=>setShowCheckout(false)} style={{ width:"100%",minHeight:40,padding:8,background:"transparent",color:"#4b5563",border:"none",fontSize:13,cursor:"pointer" }}>← ກັບໄປ</button>
      </div>
    )}
  </>);

  const finalize = (pmtOverride) => {
    const p = pmtOverride || payment;
    if (cart.length === 0 || dlvBad) return;
    const order = {
      id: genId(), date: new Date().toISOString(),
      items: cart.map(({ image, ...c }) => c), total: subtotal, discount, payment: p, // never store menu photos in a bill
      received: p==="cash" ? Number(received) : null,
      note: p==="foc" ? (focReason || "FOC") : note,
      bank: payInfo(p).bank ? bank : null,
      // The rate is copied onto the sale, so editing the % later leaves every past
      // order reading exactly as it did on the day it was rung up.
      feePct: payInfo(p).fee ? (Number(fees[p]) || 0) : null,
      cashier, shiftId: currentShift?.id, voided: false,
      parkedName: parkedName || null,
      deliveryFee: dFee || null, deliveryPaid: dFee ? (dlv.to==="shop" ? dlv.via : "driver") : null,
    };
    onSale(order);
    // Paying an order: the order now points at this bill, and holds what was really sold.
    if (String(parkedId||"").startsWith(ORDER_TAG)) orders.save(parkedId.slice(ORDER_TAG.length), "order", { saleId:order.id, items:order.items.map(i => ({ id:String(i.id), name:loafName(i.name), nameLao:loafName(i.nameLao), price:itemPrice(i), qty:i.qty, ...(i.custom?{ custom:true }:{}) })) });
    if (channel.cats) pickChannel(CHANNELS[0]);   // the next customer is usually at the counter
    playSaleSound(); // 🔔 chime on a completed sale
    setReceipt(order);
    // remove from parked if this was a resumed order
    if (parkedId) setParkedOrders(parkedOrders.filter(p => p.id !== parkedId));
    clearCart();
  };

  const checkout = () => {
    if (cart.length === 0) return;
    finalize();
  };

  const parkOrder = (name) => {
    const parked = {
      id: parkedId || genId(),
      name, items: cart, discount, note, dlv,
      parkedAt: new Date().toISOString(),
      cashier,
    };
    const updated = parkedOrders.some(p => p.id === parkedId)
      ? parkedOrders.map(p => p.id === parkedId ? parked : p)
      : [...parkedOrders, parked];
    setParkedOrders(updated);
    clearCart();
    setShowParkModal(false);
  };

  const resumeParked = (parked) => {
    setCart(parked.items);
    setDiscount(parked.discount || 0);
    setNote(parked.note || "");
    setDlv({ ...NO_DLV, ...parked.dlv });
    setParkedId(parked.id);
    setParkedName(parked.name);
    setShowParkedList(false);
    const first = parked.items.find(i => !i.custom);
    if (first && channelOf(first.cat).id !== channel.id) pickChannel(channelOf(first.cat));
  };

  const deleteParked = (id) => {
    if (!window.confirm("ລຶບລາຍການພັກ?")) return;
    setParkedOrders(parkedOrders.filter(p => p.id !== id));
  };

  const payOrder = (o) => {
    if (cart.length > 0) { alert("ໃນກະຕ່າມີລາຍການຄ້າງຢູ່ — ຊຳລະ, ພັກໄວ້ ຫຼື ລ້າງກ່ອນ ແລ້ວຄ່ອຍຮັບເງິນອໍເດີ້"); return; }
    clearCart(); setUndo(null);
    setCart(o.items.map(i => { const m = menu.find(x => String(x.id) === String(i.id)); return { cat:"custom", emoji:"🎁", ...(m||{}), id:m?m.id:i.id, name:i.name, nameLao:i.nameLao, price:i.price, qty:i.qty, addons:[], ...(i.custom?{ custom:true }:{}) }; }));
    setParkedId(ORDER_TAG + o.id); setParkedName(ordName(o));   // the number only: bills are in the open tables
    if (o.how !== "pickup") setDlv({ ...NO_DLV,on:true });   // going out: offer the delivery cost
    pickChannel(CHANNELS[0]); setShowOrders(false); setShowCheckout(true); if (isMobile) setShowCartMobile(true);
  };
  const today = localDay(new Date());
  const dueNow = orders.ready ? orders.docs.filter(d => d.kind==="order" && !d.data.cancelled && !d.data.doneAt && d.data.date <= today).length : 0;
  const channelTabs = (
    <div role="tablist" style={{ display:"flex",boxSizing:"border-box",width:mode==="desktop"?"auto":"100%",background:"rgba(0,0,0,0.3)",borderRadius:"calc(12px * var(--r,1))",padding:3,gap:mode==="phone"?0:3,flexShrink:0 }}>
      {[...CHANNELS, ORDER_TAB].map(c => { const isOrders = c.id==="orders", on = isOrders ? showOrders : !showOrders && c.id===channel.id; return (
        <button key={c.id} role="tab" aria-selected={on} onClick={()=>{ setShowOrders(isOrders); if (!isOrders && (!showOrders || c.id!==channel.id)) pickChannel(c); }} style={{
          flex:mode==="desktop"?"none":mode==="phone"?"1 1 auto":1,minHeight:44,padding:mode==="phone"?"0 5px":"0 12px",borderRadius:"calc(10px * var(--r,1))",border:"none",cursor:"pointer",whiteSpace:"nowrap",fontFamily:"inherit",
          background:on?(c.on||"var(--hi,#f4d03f)"):"transparent",color:on?"var(--ink,#1a1a2e)":"#f3f4f6",fontWeight:700,fontSize:mode==="phone"?13:14
        }}>{mode==="phone" ? noEmoji(c.label) : <Lab n={c.id==="shop"?"store":c.id==="panda"?"foodpanda":isOrders?"calendar":"eget"} t={c.label} />}{isOrders && dueNow>0 && <span style={{ marginLeft:5,display:"inline-block",minWidth:20,padding:"0 5px",boxSizing:"border-box",borderRadius:10,background:"var(--bad,#dc2626)",color:"#fff",fontSize:12,lineHeight:"20px",textAlign:"center" }}>{dueNow}</span>}</button>
      ); })}
    </div>
  );
  if (showOrders) return <OrdersView api={orders} tabs={channelTabs} menu={menu} sales={orders.sales} canPay={!!currentShift} onPay={payOrder} mode={mode} />;

  if (!currentShift) return (
    <div style={{ display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",background:"var(--page,#f0ece4)",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",flexDirection:"column",gap:12 }}>
      <div style={{ fontSize:60 }}>🌅</div>
      <div style={{ fontSize:18,fontWeight:700 }}>ກະຍັງບໍ່ໄດ້ເປີດ</div>
      <button onClick={onOpenShift} style={{ padding:"16px 40px",marginTop:6,background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(12px * var(--r,1))",fontWeight:700,fontSize:18,cursor:"pointer",fontFamily:"inherit" }}>🌅 ເປີດກະ</button>
      <button onClick={()=>setShowOrders(true)} style={{ padding:"12px 28px",background:"var(--card,#fff)",color:"var(--ink2,#374151)",border:"1px solid var(--line2,#d1d5db)",borderRadius:"calc(12px * var(--r,1))",fontWeight:700,fontSize:16,cursor:"pointer",fontFamily:"inherit" }}>📅 ອໍເດີ້{dueNow>0 && ` (${dueNow})`}</button>
    </div>
  );

  // Beside the search box on a tablet, where the category chips need the width below.
  const sizeControls = (
    <>
          <div role="group" aria-label="look" style={{ display:"flex",alignItems:"center",gap:6,paddingLeft:8 }}>
            <span style={{ fontSize:13,color:"#e5e7eb",whiteSpace:"nowrap" }}>ຮູບແບບ</span>
            {LOOKS.map(l => <button key={l.id} onClick={()=>setLook(l.id)} aria-pressed={look===l.id} style={{ height:44,padding:"0 12px",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",whiteSpace:"nowrap",fontFamily:"inherit",fontSize:14,fontWeight:700,border:look===l.id?"2px solid #fff":"2px solid transparent",background:l.bg,color:l.fg }}>{l.label}</button>)}
          </div>
          {/* Menu text size: A−/A＋ (independent of the card/photo size below) */}
          <div style={{ display:"flex",alignItems:"center",gap:8,paddingLeft:8 }}>
            <span style={{ fontSize:13,color:"#e5e7eb",whiteSpace:"nowrap" }}>ໂຕໜັງສື</span>
            <button onClick={()=>setTxt(txtIdx-1)} disabled={txtIdx<=0} title="ໂຕໜັງສືນ້ອຍລົງ / smaller text" style={{
              width:44,height:44,borderRadius:"calc(8px * var(--r,1))",border:"none",cursor:txtIdx<=0?"default":"pointer",
              background:txtIdx<=0?"rgba(255,255,255,0.06)":"rgba(255,255,255,0.15)",color:"#fff",fontSize:12,fontWeight:700,lineHeight:1,padding:0
            }}>A−</button>
            <button onClick={()=>setTxt(txtIdx+1)} disabled={txtIdx>=TEXT_SCALES.length-1} title="ໂຕໜັງສືໃຫຍ່ຂຶ້ນ / bigger text" style={{
              width:44,height:44,borderRadius:"calc(8px * var(--r,1))",border:"none",cursor:txtIdx>=TEXT_SCALES.length-1?"default":"pointer",
              background:txtIdx>=TEXT_SCALES.length-1?"rgba(255,255,255,0.06)":"rgba(255,255,255,0.15)",color:"#fff",fontSize:15,fontWeight:700,lineHeight:1,padding:0
            }}>A＋</button>
          </div>
          {/* Menu photo size: −/+ (zoom out = more per row, zoom in = bigger photos) */}
          <div style={{ display:"flex",alignItems:"center",gap:8,paddingLeft:8 }}>
            <span style={{ fontSize:13,color:"#e5e7eb",whiteSpace:"nowrap" }}>ຂະໜາດ</span>
            <button onClick={()=>setIdx(sizeIdx-1)} disabled={sizeIdx<=0} title="ນ້ອຍລົງ / smaller" style={{
              width:44,height:44,borderRadius:"calc(8px * var(--r,1))",border:"none",cursor:sizeIdx<=0?"default":"pointer",
              background:sizeIdx<=0?"rgba(255,255,255,0.06)":"rgba(255,255,255,0.15)",color:"#fff",fontSize:18,fontWeight:700,lineHeight:1,padding:0
            }}>−</button>
            <button onClick={()=>setIdx(sizeIdx+1)} disabled={sizeIdx>=MENU_SIZES.length-1} title="ໃຫຍ່ຂຶ້ນ / larger" style={{
              width:44,height:44,borderRadius:"calc(8px * var(--r,1))",border:"none",cursor:sizeIdx>=MENU_SIZES.length-1?"default":"pointer",
              background:sizeIdx>=MENU_SIZES.length-1?"rgba(255,255,255,0.06)":"rgba(255,255,255,0.15)",color:"#fff",fontSize:18,fontWeight:700,lineHeight:1,padding:0
            }}>＋</button>
          </div>
    </>
  );

  const rail = pro && !isMobile && groups.length > 1;
  const grid = (
        <div className="grid-responsive products" style={{ gap:pro?8:10,padding:pro?10:14,flex:1,...(pro?{ gridAutoRows:"max-content" }:null),...(rail?{ minHeight:0,overflowY:"auto" }:null),display:"grid",alignContent:"start",gridTemplateColumns:`repeat(auto-fill,minmax(${pro?Math.round(cardMin*1.14):cardMin}px,1fr))` }}>
          {filtered.map(item => {
            const hasAddons = ADDON_CATEGORIES.includes(item.cat) && addons.length > 0;
            if (look==="pro") { const n = cart.reduce((t,c)=>t+(c.id===item.id?c.qty:0),0), ph = Math.round(56*cardMin/148); return (
              <button key={item.id} onClick={()=>onMenuClick(item)} className="ppb-tile" style={{ "--g":GROUP_TINT[groupOf(item)]||"#6C7A89",minHeight:ph+12 }}>
                {item.image ? <img src={item.image} alt="" style={{ width:ph,height:ph }} /> : <span className="ph" style={{ width:ph,height:ph,fontSize:Math.round(ph*0.5) }}>{item.emoji}</span>}
                <span className="tx">
                  <b style={{ fontSize:fs(14) }}>{item.nameLao||item.name}</b>
                  {item.nameLao && <small style={{ fontSize:fs(12) }}>{item.name}</small>}
                  <i style={{ fontSize:fs(15) }}>{formatKip(item.price)}</i>
                </span>
                {n>0 && <span className="n" aria-label={`${n} ໃນລາຍການ`}>{n}</span>}
              </button>
            ); }
            if (look==="french") return (
              <button key={item.id} onClick={()=>onMenuClick(item)} className="ppb-etal">
                {item.image ? <img src={item.image} alt="" style={{ height:imgH+10 }} /> : <span className="ph" style={{ height:imgH+10,fontSize:Math.round(imgH*0.48) }}>{item.emoji}</span>}
                <span className="tag" style={{ fontSize:fs(14) }}>{formatKip(item.price)}</span>
                <span className="en" style={{ fontSize:fs(15) }}>{item.name}</span>
                <span className="la" style={{ fontSize:fs(13) }}>{item.nameLao}</span>
              </button>
            );
            return (
              <button key={item.id} onClick={()=>onMenuClick(item)} style={{
                background:"var(--card,#fff)",border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(12px * var(--r,1))",padding:0,
                cursor:"pointer",textAlign:"center",position:"relative",boxShadow:"0 1px 4px rgba(0,0,0,0.06)",
                overflow:"hidden",display:"flex",flexDirection:"column"
              }}>
                {item.popular && <span style={{ position:"absolute",top:6,right:6,background:"var(--hi,#f4d03f)",color:"var(--ink,#1a1a2e)",fontSize:9,fontWeight:700,padding:"2px 5px",borderRadius:"calc(4px * var(--r,1))",zIndex:1 }}>🔥</span>}
                {hasAddons && <span style={{ position:"absolute",top:6,left:6,background:"var(--price-soft,#ede9fe)",color:"var(--price,#7c3aed)",fontSize:9,fontWeight:700,padding:"2px 5px",borderRadius:"calc(4px * var(--r,1))",zIndex:1 }}>✨</span>}
                {item.image
                  ? <img src={item.image} alt={item.name} style={{ width:"100%",height:imgH,objectFit:"cover",display:"block",flexShrink:0 }} />
                  : <div style={{ width:"100%",height:imgH,display:"flex",alignItems:"center",justifyContent:"center",background:"var(--softer,#f9fafb)",fontSize:Math.round(imgH*0.48),flexShrink:0 }}>{item.emoji}</div>}
                <div style={{ padding:"8px 8px 10px",display:"flex",flexDirection:"column",gap:2 }}>
                  <div style={{ fontSize:fs(12),fontWeight:600,color:"var(--ink,#1a1a2e)",lineHeight:1.3 }}>{item.name}</div>
                  <div style={{ fontSize:fs(11),color:"var(--mute,#6b7280)" }}>{item.nameLao}</div>
                  <div style={{ fontSize:fs(13),fontWeight:700,color:"var(--price,#7c3aed)",marginTop:2 }}>{formatKip(item.price)}</div>
                </div>
              </button>
            );
          })}
          {filtered.length===0 && <div style={{ gridColumn:"1/-1",textAlign:"center",padding:40,color:"var(--faint,#9ca3af)" }}>ບໍ່ພົບເມນູ</div>}
        </div>
  );

  return (
    <div style={{ display:"flex",width:"100%",height:"100vh",fontFamily:"var(--font,'Noto Sans Lao','Segoe UI',sans-serif)",background:"var(--page,#f0ece4)",overflow:"hidden" }}>
      <div style={{ flex:1,minWidth:0,display:"flex",flexDirection:"column",overflowY:rail?"hidden":"auto" }}>
        <div style={{ padding:"10px 10px 8px",background:channel.bar,display:"flex",gap:8,alignItems:"center",flexWrap:mode==="desktop"?"nowrap":"wrap",flexShrink:0 }}>
          {channelTabs}
          <input placeholder={plain?"🔍 ຄົ້ນຫາ...":"ຄົ້ນຫາ..."} value={search} onChange={e=>setSearch(e.target.value)}
            style={{ flex:1,minWidth:0,height:48,padding:"0 14px",borderRadius:"calc(10px * var(--r,1))",border:"none",background:"rgba(255,255,255,0.15)",color:"#fff",fontSize:14,outline:"none" }} />
          {isMobile && (
            <button aria-label="cart" onClick={()=>setShowCartMobile(true)} style={{
              padding:"0 14px",minHeight:48,borderRadius:"calc(10px * var(--r,1))",border:"none",cursor:"pointer",
              background: cart.length>0 ? "var(--hi,#f4d03f)" : "rgba(255,255,255,0.12)",
              color: cart.length>0 ? "var(--ink,#1a1a2e)" : "#fff",fontWeight:700,fontSize:13,position:"relative",whiteSpace:"nowrap"
            }}>
              <Ico n="cart" e="🛒" /> {cart.reduce((s,c)=>s+c.qty,0)}
              {cart.length > 0 && (
                <span style={{ position:"absolute",top:-4,right:-4,background:"var(--bad,#dc2626)",color:"#fff",borderRadius:"50%",width:18,height:18,fontSize:10,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center" }}>
                  {cart.length}
                </span>
              )}
            </button>
          )}
          <button onClick={()=>setShowParkedList(true)} style={{
            padding:"0 14px",minHeight:48,borderRadius:"calc(10px * var(--r,1))",border:"none",cursor:"pointer",
            background: parkedOrders.length>0 ? "var(--warn,#ea580c)" : "rgba(255,255,255,0.12)",
            color:"#fff",fontWeight:700,fontSize:13,position:"relative",whiteSpace:"nowrap"
          }}>
            <Lab n="park" t="📋 ພັກໄວ້" />
            {parkedOrders.length > 0 && (
              <span style={{ position:"absolute",top:-4,right:-4,background:"var(--card,#fff)",color:"var(--warn,#ea580c)",borderRadius:"50%",width:20,height:20,fontSize:11,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center" }}>
                {parkedOrders.length}
              </span>
            )}
          </button>
          <button onClick={()=>setShowSizes(v=>!v)} aria-expanded={showSizes} title="ຂະໜາດ / size" style={{ width:48,height:48,flexShrink:0,borderRadius:"calc(10px * var(--r,1))",border:"none",cursor:"pointer",background:showSizes?"rgba(255,255,255,0.35)":"rgba(255,255,255,0.12)",color:"#fff",fontWeight:700,fontSize:15 }}>Aa</button>
        </div>
        {showSizes && <div style={{ display:"flex",gap:10,padding:"0 10px 8px",background:channel.bar,justifyContent:"flex-end",flexWrap:"wrap",flexShrink:0 }}>{sizeControls}</div>}
        {parkedName && (
          <div style={{ padding:"8px 14px",background:"#fed7aa",fontSize:13,color:"#9a3412",fontWeight:600,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
            <span>📋 ກຳລັງແກ້ໄຂ: <b>{parkedName}</b></span>
            <button onClick={clearWithUndo} style={{ padding:"4px 10px",background:"var(--card,#fff)",color:"#9a3412",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>ຍົກເລີກ</button>
          </div>
        )}
        <div className="ppb-cats" style={{ display:"flex",scrollbarWidth:"none",background:channel.bar,padding:"0 10px 8px",gap:6,overflowX:"auto",flexShrink:0,alignItems:"center" }}>
          {[...(popularCount > 0 && !channel.cats ? [{ id:"__popular__",label:"🔥 ຂາຍດີ" }] : []), ...tabs.filter(c => showMore || !MORE_CATS.includes(c.id))].map(c => { const on = cat===c.id; return (
            <button key={c.id} ref={c.id===MORE_CATS[MORE_CATS.length-1] ? moreEnd : undefined} onClick={()=>pickCat(c.id)} style={{ padding:"0 14px",minHeight:44,flexShrink:0,borderRadius:"calc(22px * var(--r,1))",cursor:"pointer",fontSize:14,whiteSpace:"nowrap",fontFamily:"inherit",border:"none",
              background:on?channel.on:"rgba(255,255,255,0.14)",color:on?"var(--ink,#1a1a2e)":"#f3f4f6",fontWeight:on?700:600 }}><Lab n={TAB_ICON[c.id]} t={c.label} /></button>
          ); })}
          {!channel.cats && tabs.some(c => MORE_CATS.includes(c.id)) && !showMore && <button aria-expanded="false" onClick={()=>setShowMore(true)} style={{ padding:"0 14px",minHeight:44,flexShrink:0,borderRadius:"calc(22px * var(--r,1))",cursor:"pointer",fontSize:14,whiteSpace:"nowrap",fontFamily:"inherit",border:"none",background:"rgba(255,255,255,0.14)",color:"#f3f4f6",fontWeight:600 }}><Lab n="more" t="⋯ ເພີ່ມເຕີມ" /></button>}
          {!channel.cats && <button onClick={()=>setCustomItem("new")} style={{ padding:"0 14px",minHeight:44,flexShrink:0,borderRadius:"calc(22px * var(--r,1))",cursor:"pointer",fontSize:14,whiteSpace:"nowrap",fontFamily:"inherit",border:"1px dashed var(--hi,#f4d03f)",background:"transparent",color:"var(--gold,#f4d03f)",fontWeight:700 }}><Lab n="plus" t="＋ ສັ່ງພິເສດ" /></button>}
        </div>
        {look==="french" && <div className="ppb-awning" aria-hidden="true" style={{ "--aw":channel.bar }} />}
        {groups.length > 1 && !rail && (
          <div style={{ display:"flex",scrollbarWidth:"none",overflowX:"auto",gap:5,padding:"6px 10px",background:"var(--card,#fff)",borderBottom:"1px solid var(--line,#e5e7eb)",flexShrink:0,position:"sticky",top:0,zIndex:2 }}>
            {[{ id:"all",label:"ທັງໝົດ" }, ...groups].map(g => (
              <button key={g.id} onClick={()=>setGroup(g.id)} style={{
                padding:"0 8px",minHeight:44,flexShrink:0,borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",fontSize:14,whiteSpace:"nowrap",fontFamily:"inherit",
                border:activeGroup===g.id?"1px solid var(--bar,#1a1a2e)":"1px solid var(--line,#e5e7eb)",
                background:activeGroup===g.id?"var(--bar,#1a1a2e)":"var(--softer,#f9fafb)",
                color:activeGroup===g.id?"var(--gold,#f4d03f)":"var(--ink,#1a1a2e)",fontWeight:activeGroup===g.id?700:600
              }}><Lab n={g.id==="all"?null:GROUP_ICON[g.id]} t={g.label} /></button>
            ))}
          </div>
        )}
        {/* Pro look, tablet and up: every product type stays on screen beside the menu */}
        {rail ? <div style={{ display:"flex",flex:1,minHeight:0 }}>
          <div className="ppb-rail">{[{ id:"all",label:"ທັງໝົດ" }, ...groups].map(g => (
            <button key={g.id} onClick={()=>setGroup(g.id)} aria-pressed={activeGroup===g.id} style={{ "--g":GROUP_TINT[g.id]||"#6C7A89" }}><Ico n={g.id==="all"?"all":GROUP_ICON[g.id]} s={22} /><span>{noEmoji(g.label)}</span></button>
          ))}</div>
          {grid}
        </div> : grid}
      </div>

      {/* cart - hidden on mobile, shown as sidebar on desktop/tablet */}
      {!isMobile && (
      <div className="cart-sidebar" style={{ width:340,background:"var(--card,#fff)",display:"flex",flexDirection:"column",borderLeft:"1px solid var(--line,#e5e7eb)" }}>
        <div style={{ padding:"14px 20px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)" }}>
          <div style={{ fontSize:16,fontWeight:700 }}><Lab n="cart" t="🛒 ລາຍການ" />{cart.some(i=>APP_PAY[i.cat]) && <span style={{ marginLeft:8,padding:"2px 8px",borderRadius:"calc(8px * var(--r,1))",background:channelOf(cart.find(i=>APP_PAY[i.cat]).cat).on,color:"var(--ink,#1a1a2e)",fontSize:12,fontWeight:700 }}>{channelOf(cart.find(i=>APP_PAY[i.cat]).cat).label}</span>}</div>
          <div style={{ fontSize:12,color:"var(--nav,#9ca3af)",marginTop:2 }}>{cart.reduce((s,c)=>s+c.qty,0)} ລາຍການ {parkedName && `· ${parkedName}`}</div>
        </div>
        <div style={{ flex:1,minHeight:0,overflowY:"auto",padding:"6px 14px" }}>{cartLines()}</div>
        {cartFooter()}
      </div>
      )}

      {/* Mobile cart modal */}
      {isMobile && showCartMobile && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"flex-end",zIndex:1000 }}>
          <div onClick={e=>e.stopPropagation()} style={{ width:"100%",maxHeight:"85vh",background:"var(--card,#fff)",borderRadius:"16px 16px 0 0",display:"flex",flexDirection:"column",animation:"slideUp 0.3s ease" }}>
            <div style={{ padding:"14px 20px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <div>
                <div style={{ fontSize:16,fontWeight:700 }}><Lab n="cart" t="🛒 ລາຍການ" />{cart.some(i=>APP_PAY[i.cat]) && <span style={{ marginLeft:8,padding:"2px 8px",borderRadius:"calc(8px * var(--r,1))",background:channelOf(cart.find(i=>APP_PAY[i.cat]).cat).on,color:"var(--ink,#1a1a2e)",fontSize:12,fontWeight:700 }}>{channelOf(cart.find(i=>APP_PAY[i.cat]).cat).label}</span>}</div>
                <div style={{ fontSize:12,color:"var(--nav,#9ca3af)",marginTop:2 }}>{cart.reduce((s,c)=>s+c.qty,0)} ລາຍການ {parkedName && `· ${parkedName}`}</div>
              </div>
              <button onClick={()=>setShowCartMobile(false)} style={{ width:32,height:32,borderRadius:"calc(8px * var(--r,1))",border:"none",background:"rgba(255,255,255,0.2)",color:"#fff",cursor:"pointer",fontSize:18 }}>✕</button>
            </div>
            <div style={{ flex:1,minHeight:0,overflowY:"auto",padding:"6px 14px" }}>{cartLines()}</div>
            {cartFooter()}
          </div>
        </div>
      )}

      {/* Parked orders list overlay */}
      {showParkedList && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.6)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:998 }} onClick={()=>setShowParkedList(false)}>
          <div onClick={e=>e.stopPropagation()} style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",maxWidth:480,width:"90%",maxHeight:"80vh",display:"flex",flexDirection:"column" }}>
            <div style={{ padding:"18px 20px",borderBottom:"1px solid var(--soft,#f3f4f6)",display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <div>
                <div style={{ fontSize:17,fontWeight:700 }}>📋 ໃບສັ່ງທີ່ພັກໄວ້</div>
                <div style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>{parkedOrders.length} ໃບ — ກົດເພື່ອສືບຕໍ່</div>
              </div>
              <button onClick={()=>setShowParkedList(false)} style={{ width:32,height:32,borderRadius:"calc(8px * var(--r,1))",border:"none",background:"var(--soft,#f3f4f6)",cursor:"pointer" }}>✕</button>
            </div>
            <div style={{ flex:1,overflowY:"auto",padding:"10px 14px" }}>
              {parkedOrders.length === 0
                ? <div style={{ textAlign:"center",padding:40,color:"var(--faint,#9ca3af)" }}><div style={{ fontSize:40 }}>📋</div><div style={{ marginTop:8,fontSize:13 }}>ຍັງບໍ່ມີໃບສັ່ງທີ່ພັກໄວ້</div></div>
                : parkedOrders.map(p => {
                  const ptotal = p.items.reduce((s,i) => s + itemPrice(i) * i.qty, 0) - (p.discount||0);
                  return (
                    <div key={p.id} style={{ display:"flex",alignItems:"center",gap:10,padding:"10px 12px",borderBottom:"1px solid var(--soft,#f3f4f6)",borderRadius:"calc(8px * var(--r,1))",background:"#fff7ed",marginBottom:6,border:"1px solid #fed7aa" }}>
                      <div style={{ fontSize:24 }}>📋</div>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:14,fontWeight:700,color:"#9a3412" }}>{p.name}</div>
                        <div style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>{fmtTime(p.parkedAt)} · {p.items.reduce((s,i)=>s+i.qty,0)} ລາຍການ</div>
                        <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>
                          {p.items.map(i=>`${i.emoji}${i.name}×${i.qty}`).join(" · ")}
                        </div>
                      </div>
                      <div style={{ fontSize:14,fontWeight:700,color:"var(--price,#7c3aed)",minWidth:80,textAlign:"right" }}>{formatKip(ptotal)}</div>
                      <button onClick={()=>resumeParked(p)} style={{ padding:"8px 12px",background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:12 }}>▶ ສືບຕໍ່</button>
                      <button onClick={()=>deleteParked(p.id)} style={{ padding:"8px 10px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",fontSize:12 }}>🗑</button>
                    </div>
                  );
                })
              }
            </div>
          </div>
        </div>
      )}

      {mixItem && cartChannel && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:16 }}>
          <div role="alertdialog" style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",padding:22,maxWidth:380,width:"100%",boxSizing:"border-box" }}>
            <div style={{ fontSize:18,fontWeight:700,marginBottom:10 }}>⚠️ ລາຄາບໍ່ຄືກັນ</div>
            <div style={{ fontSize:15,lineHeight:1.6,marginBottom:16 }}>ໃບບິນນີ້ແມ່ນ <b>{cartChannel.label}</b>, ແຕ່ <b>{mixItem.name}</b> ແມ່ນລາຄາ <b>{channelOf(mixItem.cat).label}</b>.<br/>ໃສ່ໃບບິນດຽວກັນບໍ່ໄດ້.</div>
            <button onClick={()=>{ setMixItem(null); pickChannel(cartChannel); }} style={{ width:"100%",minHeight:48,borderRadius:"calc(10px * var(--r,1))",border:"none",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",fontWeight:700,fontSize:15,cursor:"pointer",fontFamily:"inherit" }}>← ກັບໄປເມນູ {cartChannel.label}</button>
            <button onClick={()=>{ setMixItem(null); setShowParkModal(true); }} style={{ width:"100%",minHeight:48,marginTop:8,borderRadius:"calc(10px * var(--r,1))",border:"1px solid #ea580c",background:"var(--card,#fff)",color:"#c2410c",fontWeight:700,fontSize:15,cursor:"pointer",fontFamily:"inherit" }}>📋 ພັກໃບບິນນີ້ໄວ້ກ່ອນ</button>
          </div>
        </div>
      )}
      {undo && cart.length===0 && (
        <div role="status" style={{ position:"fixed",left:"50%",transform:"translateX(-50%)",bottom:isMobile?"calc(76px + env(safe-area-inset-bottom, 0px))":20,zIndex:990,background:"var(--bar,#1a1a2e)",color:"#fff",borderRadius:"calc(12px * var(--r,1))",padding:"6px 6px 6px 16px",display:"flex",alignItems:"center",gap:14,boxShadow:"0 6px 20px rgba(0,0,0,0.3)",whiteSpace:"nowrap" }}>
          <span style={{ fontSize:14 }}>ລ້າງລາຍການແລ້ວ</span>
          <button onClick={undoClear} style={{ minHeight:44,padding:"0 16px",borderRadius:"calc(8px * var(--r,1))",border:"none",background:"var(--hi,#f4d03f)",color:"var(--ink,#1a1a2e)",fontWeight:700,fontSize:14,cursor:"pointer",fontFamily:"inherit" }}>↩ ເອົາຄືນ</button>
        </div>
      )}
      {customItem && <CustomItemModal item={customItem==="new" ? null : customItem} onSave={saveCustom} onCancel={()=>setCustomItem(null)}
        onRemove={()=>{ setCart(prev=>prev.filter(c=>c.id!==customItem.id)); setCustomItem(null); }} />}
      {addonItem && <AddonModal item={addonItem} addons={addons} onConfirm={(a, sw) => { addToCart(addonItem, a, sw); setAddonItem(null); }} onCancel={()=>setAddonItem(null)} />}
      {showParkModal && <ParkModal onConfirm={parkOrder} onCancel={()=>setShowParkModal(false)} />}
      {showQR && <QRModal items={cart} subtotal={subtotal} discount={discount} delivery={shopFee} toDriver={dFee-shopFee} amount={due} bank={bank} onConfirm={()=>finalize("transfer")} onCancel={()=>setShowQR(false)} />}
      {receipt && <ReceiptModal order={receipt} shopInfo={shopInfo} onClose={()=>setReceipt(null)} onSaveRemark={(o)=>{ setReceipt(o); onUpdateSale && onUpdateSale(o); }} />}
    </div>
  );
}

// ============================================================
// DASHBOARD
// ============================================================
// ── Recharts custom tooltip ──────────────────────────────────
function KipTooltip({ active, payload, label, masked }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:"var(--card,#fff)", border:"1px solid var(--line,#e5e7eb)", borderRadius:"calc(8px * var(--r,1))", padding:"8px 12px", fontSize:12, boxShadow:"0 2px 8px rgba(0,0,0,0.1)" }}>
      <div style={{ fontWeight:700, marginBottom:4, color:"var(--ink,#1a1a2e)" }}>{label}</div>
      {payload.map((p,i)=>(
        <div key={i} style={{ color:p.color || "var(--price,#7c3aed)" }}>
          {p.name}: {typeof p.value === "number" && p.name !== "ໃບບິນ" ? maskKip(masked, p.value) : p.value}
        </div>
      ))}
    </div>
  );
}

// ── Sync-status badge ─────────────────────────────────────────
function SyncBadge() {
  const [status, setStatus] = useState("checking");
  useEffect(() => {
    checkConnection().then(setStatus);
    const id = setInterval(() => checkConnection().then(setStatus), 30000);
    return () => clearInterval(id);
  }, []);
  const cfg = {
    online:   { bg:"#dcfce7", color:"var(--ok,#16a34a)", label:"🟢 Cloud Sync" },
    offline:  { bg:"#fed7aa", color:"var(--warn,#ea580c)", label:"🟡 Offline" },
    "no-db":  { bg:"#f3f4f6", color:"var(--mute,#6b7280)", label:"⚪ Local Only" },
    checking: { bg:"#f3f4f6", color:"var(--mute,#6b7280)", label:"… Checking" },
  }[status] || { bg:"#f3f4f6", color:"var(--mute,#6b7280)", label:"—" };
  return (
    <div style={{ padding:"5px 10px", background:cfg.bg, borderRadius:"calc(20px * var(--r,1))", fontSize:11, fontWeight:600, color:cfg.color, whiteSpace:"nowrap" }}>
      {cfg.label}
    </div>
  );
}

// Full-width warning bar shown whenever the cloud database is unreachable, so
// staff notice immediately that sales are NOT syncing across devices.
function OfflineBanner() {
  const [status, setStatus] = useState("checking");
  useEffect(() => {
    checkConnection().then(setStatus);
    const id = setInterval(() => checkConnection().then(setStatus), 15000);
    return () => clearInterval(id);
  }, []);
  // A device whose localStorage is full keeps syncing and keeps showing rows, but
  // nothing survives a reload. That looks exactly like "the data disappeared", so
  // it needs saying out loud -- louder than being offline, which at least keeps
  // the bills safe on the device.
  const [full, setFull] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setFull(storIsFull()), 5000);
    return () => clearInterval(id);
  }, []);
  if (full) return (
    <div style={{
      position:"sticky", top:0, zIndex:51,
      width:"100%", background:"#b91c1c", color:"#fff",
      fontFamily:"var(--font,'Noto Sans Lao',sans-serif)", fontSize:12, fontWeight:700,
      textAlign:"center", padding:"6px 10px", lineHeight:1.4, flexShrink:0,
    }}>
      ⚠️ ພື້ນທີ່ໃນເຄື່ອງເຕັມ — ຂໍ້ມູນໃໝ່ຈະຫາຍເມື່ອປິດແອັບ! ລຶບຮູບເມນູອອກ<br/>
      Storage full — new data will be LOST on reload. Remove menu photos.
    </div>
  );
  if (status === "online" || status === "checking") return null;
  const isNoDb = status === "no-db";
  return (
    <div style={{
      position:"sticky", top:0, zIndex:50,
      width:"100%", background: isNoDb ? "#6b7280" : "var(--bad,#dc2626)", color:"#fff",
      fontFamily:"var(--font,'Noto Sans Lao',sans-serif)", fontSize:12, fontWeight:700,
      textAlign:"center", padding:"6px 10px", lineHeight:1.4, flexShrink:0,
    }}>
      {isNoDb
        ? "⚪ Local Only — ບໍ່ໄດ້ເຊື່ອມຕໍ່ Cloud (ບໍ່ sync ລະຫວ່າງເຄື່ອງ)"
        : "🔴 Offline — ຍັງບໍ່ sync ຂຶ້ນ Cloud! ຂໍ້ມູນຍັງຢູ່ໃນເຄື່ອງນີ້ເທົ່ານັ້ນ / Sales are NOT syncing to other devices"}
    </div>
  );
}

// Detects when a newer build has been deployed and offers a one-tap update, so
// devices never get stuck on an old build (which is what breaks cross-device sync
// and slows things down). Compares the loaded JS bundle to the one referenced by
// the freshly-fetched index.html — no service worker, no extra DB load.
function UpdateBanner() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const cur = (document.querySelector('script[type="module"][src*="/assets/index-"]')?.src || "").match(/assets\/index-[^"'/]+\.js/);
    const currentFile = cur ? cur[0] : null;
    if (!currentFile) return; // dev server / can't detect — skip
    let stopped = false;
    const base = (import.meta.env.BASE_URL || "/");
    const check = async () => {
      try {
        const res = await fetch(`${base}?cb=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const html = await res.text();
        const m = html.match(/assets\/index-[^"'/]+\.js/);
        if (!stopped && m && m[0] !== currentFile) setReady(true);
      } catch {}
    };
    const t = setTimeout(check, 10000);          // shortly after load
    const id = setInterval(check, 3 * 60 * 1000); // and every 3 min
    return () => { stopped = true; clearTimeout(t); clearInterval(id); };
  }, []);
  if (!ready) return null;
  const reload = async () => {
    try { if (window.caches) { const n = await caches.keys(); await Promise.all(n.map(k => caches.delete(k))); } } catch {}
    window.location.replace((import.meta.env.BASE_URL || "/") + "?v=" + Date.now());
  };
  return <UpdatePrompt onReload={reload} />;
}

// Once a new build is found, update on our own if the till is idle. A device left
// on a broken build is worse than a reload: an unnoticed banner is how a bad build
// stayed on the tablet through a whole service. An order in progress always wins —
// the countdown pauses while there is anything in the cart.
function UpdatePrompt({ onReload }) {
  const [left, setLeft] = useState(15);
  const busy = () => {
    try { return (stor.get("orderDraft", { cart: [] }).cart || []).length > 0; } catch { return false; }
  };
  useEffect(() => {
    const id = setInterval(() => {
      if (busy()) { setLeft(15); return; }              // mid-order: hold off
      setLeft(n => { if (n <= 1) { clearInterval(id); onReload(); return 0; } return n - 1; });
    }, 1000);
    return () => clearInterval(id);
  }, [onReload]);
  const waiting = busy();
  return (
    <div onClick={onReload} style={{
      position:"sticky", top:0, zIndex:60, width:"100%", background:"#2563eb", color:"#fff",
      fontFamily:"var(--font,'Noto Sans Lao',sans-serif)", fontSize:13, fontWeight:700,
      textAlign:"center", padding:"9px 10px", cursor:"pointer", flexShrink:0,
    }}>
      🔄 ມີເວີຊັນໃໝ່ — ແຕະເພື່ອອັບເດດ / New version available — tap to update
      <span style={{ fontWeight:400, opacity:0.85 }}>
        {waiting ? " · ຈະອັບເດດເມື່ອຂາຍແລ້ວ / will update once the cart is clear" : ` · ອັບເດດເອງໃນ ${left} ວິ / auto in ${left}s`}
      </span>
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────
// The menu entry a sold line belongs to today, so a renamed product stays one product
// in the ranking. The name (not the id) is the key: counter, Panda and eGet entries
// of the same product have different ids and must still add up together.
// Exception: the starter-menu slots were later reused for other products (id 1 was
// Croissant, now Shio Pan), so a line still carrying its starter name keeps it.
const STARTER_NAMES = new Map(INITIAL_MENU.map(m => [String(m.id), m.name]));
const soldAs = (it, menuById) => {
  const id = String(it.id);
  const now = menuById.get(id);
  return now && now.name && STARTER_NAMES.get(id) !== it.name ? now : it;
};

function DashboardView({ sales, menu, masked, onToggleNumbers }) {
  const K = (v) => maskKip(masked, v);
  const [range, setRange] = useState("today");
  const [selectedDate, setSelectedDate] = useState(localDay(new Date()));
  const [aiInsight, setAiInsight] = useState("");
  const [loadingAI, setLoadingAI] = useState(false);
  const now = new Date();

  const orderNet = (o) => o.items.reduce((s,i) => s + itemPrice(i)*i.qty, 0) - (o.discount||0);

  // Parse selected date and compute range boundaries
  const selDate = new Date(selectedDate);
  let rangeStart, rangeEnd;

  if (range === "today") {
    rangeStart = new Date(selDate);
    rangeStart.setHours(0, 0, 0, 0);
    rangeEnd = new Date(selDate);
    rangeEnd.setHours(23, 59, 59, 999);
  } else if (range === "week") {
    rangeStart = new Date(selDate);
    rangeStart.setDate(selDate.getDate() - 7);
    rangeStart.setHours(0, 0, 0, 0);
    rangeEnd = new Date(selDate);
    rangeEnd.setHours(23, 59, 59, 999);
  } else if (range === "month") {
    rangeStart = new Date(selDate.getFullYear(), selDate.getMonth(), 1);
    rangeStart.setHours(0, 0, 0, 0);
    rangeEnd = new Date(selDate.getFullYear(), selDate.getMonth() + 1, 0);
    rangeEnd.setHours(23, 59, 59, 999);
  } else if (range === "annual") {
    rangeStart = new Date(selDate.getFullYear(), 0, 1);
    rangeStart.setHours(0, 0, 0, 0);
    rangeEnd = new Date(selDate.getFullYear(), 11, 31);
    rangeEnd.setHours(23, 59, 59, 999);
  }

  const filtered = sales.filter(s => {
    if (s.deleted || s.voided || s.payment === "foc") return false;
    const d = new Date(s.date);
    return d >= rangeStart && d <= rangeEnd;
  });

  const totalRevenue = filtered.reduce((s,o) => s + orderNet(o), 0);
  const totalOrders  = filtered.length;
  const avg          = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  const byPay        = (id) => filtered.filter(o=>o.payment===id).reduce((s,o)=>s+orderNet(o),0);
  const cashSales    = byPay("cash");
  const qrSales      = byPay("qr");
  const transferSales= byPay("transfer");
  // Delivery bills are recorded at the price the customer paid. The platform keeps
  // its commission, so revenue and the amount actually banked differ — show both.
  const dlSales   = filtered.filter(o=>payInfo(o.payment).fee);
  const dlGross   = dlSales.reduce((s,o)=>s+orderNet(o),0);
  const dlFee     = dlSales.reduce((s,o)=>s+orderFee(o),0);
  const dlPayout  = dlGross - dlFee;
  // Revenue less what the platforms keep: the cash the shop will really see.
  const netRevenue = totalRevenue - dlFee;
  const focCount = sales.filter(s => {
    if (s.deleted || s.payment !== "foc") return false;
    const d = new Date(s.date);
    return d >= rangeStart && d <= rangeEnd;
  }).length;

  // Top items
  const menuById = new Map((menu || []).map(m => [String(m.id), m]));
  const itemCounts = {};
  filtered.forEach(o => o.items.forEach(it => {
    const p = soldAs(it, menuById);
    const name = String(p.name || "").trim();
    if (!itemCounts[name]) itemCounts[name] = { name, nameLao:p.nameLao, emoji:p.emoji || "", qty:0, rev:0 };
    itemCounts[name].qty += it.qty;
    itemCounts[name].rev += itemPrice(it) * it.qty;
  }));
  const topItems = Object.values(itemCounts).sort((a,b) => b.qty - a.qty).slice(0, 8);

  // 7-day trend (always last 7 days regardless of range filter)
  const dayTrend = Array.from({ length:7 }, (_,i) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (6-i));
    const ds = d.toDateString();
    const daySales = sales.filter(s => !s.voided && s.payment!=="foc" && new Date(s.date).toDateString()===ds);
    return {
      date: `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`,
      ລາຍຮັບ: daySales.reduce((s,o) => s+orderNet(o), 0),
      ໃບບິນ: daySales.length,
    };
  });

  // Hourly (7am–9pm)
  const hourly = Array.from({ length:15 }, (_,i) => {
    const h = i + 7;
    const hrSales = filtered.filter(o => new Date(o.date).getHours() === h);
    return {
      hour: `${h}h`,
      ລາຍຮັບ: hrSales.reduce((s,o) => s+orderNet(o), 0),
      ໃບບິນ: hrSales.length,
    };
  });

  // Top-6 chart data
  const topChartData = topItems.slice(0,6).map(it => ({
    name: (lookNow==="classic" ? it.emoji + " " : "") + it.name.split(" ").slice(0,2).join(" "),
    ຊິ້ນ: it.qty,
    ລາຍຮັບ: it.rev,
  }));

  const BAR_COLORS = ["#7c3aed","#2563eb","#16a34a","#ea580c","#0891b2","#db2777"];

  const getAI = async () => {
    setLoadingAI(true);
    const summary = `Pan Pan Bake Vientiane, ${range}: Revenue ${K(totalRevenue)}, Orders ${totalOrders}, Avg ${K(avg)}, Cash ${K(cashSales)}, QR ${K(qrSales)}, FOC ${focCount}, Top: ${topItems.slice(0,5).map(i=>`${i.name}(${i.qty})`).join(", ")}`;
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ model:"claude-sonnet-4-20250514", max_tokens:1000, messages:[{ role:"user", content:`Business analyst for Lao bakery. 3-4 actionable insights in Lao+English bullets:\n${summary}` }] }) });
      const d = await res.json();
      setAiInsight(d.content?.[0]?.text || "Error");
    } catch { setAiInsight("ກະລຸນາລອງໃໝ່"); }
    setLoadingAI(false);
  };

  return (
    <div style={{ padding:"20px 24px", fontFamily:"var(--font,'Noto Sans Lao',sans-serif)", background:"var(--page,#f0ece4)", minHeight:"100vh" }}>

      {/* Header */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, flexWrap:"wrap", gap:10 }}>
        <div>
          <h1 style={{ margin:0, fontSize:22, fontWeight:700 }}>📊 Dashboard</h1>
          <div style={{ fontSize:13, color:"var(--mute,#6b7280)" }}>ລາຍງານຍອດຂາຍ</div>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
          <EyeToggle masked={masked} onToggle={onToggleNumbers} />
          <SyncBadge />
        </div>
      </div>

      {/* Range & Date Selection */}
      <div style={{ display:"flex", gap:8, alignItems:"center", marginBottom:16, flexWrap:"wrap" }}>
        <div style={{ display:"flex", gap:6 }}>
          {[["today","ມື້ນີ້"],["week","7ວັນ"],["month","ເດືອນ"],["annual","ປີ"]].map(([v,l]) => (
            <button key={v} onClick={()=>setRange(v)} style={{ padding:"8px 14px", borderRadius:"calc(20px * var(--r,1))", border:"none", cursor:"pointer", background:range===v?"var(--bar,#1a1a2e)":"var(--card,#fff)", color:range===v?"var(--gold,#f4d03f)":"var(--ink2,#374151)", fontWeight:range===v?700:500, fontSize:13 }}>{l}</button>
          ))}
        </div>
        <input type="date" value={selectedDate} onChange={e=>setSelectedDate(e.target.value)} style={{ padding:"8px 12px", borderRadius:"calc(8px * var(--r,1))", border:"1px solid var(--line,#e5e7eb)", fontSize:13 }} />
        <button onClick={()=>{const d=new Date(selectedDate);d.setDate(d.getDate()-1);setSelectedDate(d.toISOString().slice(0,10));}} style={{ padding:"8px 12px", borderRadius:"calc(8px * var(--r,1))", border:"1px solid var(--line,#e5e7eb)", background:"var(--card,#fff)", cursor:"pointer", fontSize:12 }}>← ກ່ອນ</button>
        <button onClick={()=>{const d=new Date(selectedDate);d.setDate(d.getDate()+1);setSelectedDate(d.toISOString().slice(0,10));}} style={{ padding:"8px 12px", borderRadius:"calc(8px * var(--r,1))", border:"1px solid var(--line,#e5e7eb)", background:"var(--card,#fff)", cursor:"pointer", fontSize:12 }}>ຕໍ່ໄປ →</button>
        <button onClick={()=>setSelectedDate(localDay(new Date()))} style={{ padding:"8px 12px", borderRadius:"calc(8px * var(--r,1))", border:"1px solid var(--line,#e5e7eb)", background:"#f0f9ff", color:"var(--sky,#0284c7)", cursor:"pointer", fontSize:12, fontWeight:600 }}>ວັນນີ້</button>
      </div>

      {/* KPI Cards: totals, then the same revenue split by payment method */}
      {[[
          ["💰","ລາຍໄດ້",K(totalRevenue),"#7c3aed"],
          ["🧾","ໃບບິນ",totalOrders,"#16a34a"],
          ["📈","ສະເລ່ຍ",K(avg),"#2563eb"],
          ...(dlFee>0 ? [["🛵","ຫຼັງຫັກຄ່າຄອມ",K(netRevenue),"#db2777"]] : [["🎁","FOC",focCount+" ໃບ","#6b7280"]]),
        ], [
          ...PAY_ORDER.map(payInfo).filter(m => !m.free && (["transfer","cash"].includes(m.id) || byPay(m.id) > 0)).map(m => [m.icon, m.lao, K(byPay(m.id)), m.tint]),
        ]].map((row, i) => (
      <div key={i} style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))", gap:12, marginBottom:i ? 20 : 12 }}>
        {row.map(([ic,l,v,c]) => (
          <div key={l} style={{ background:"var(--card,#fff)", borderRadius:"calc(12px * var(--r,1))", padding:14, border:"1px solid var(--line,#e5e7eb)" }}>
            <div style={{ fontSize:20 }}>{ic}</div>
            <div style={{ fontSize:11, color:"var(--mute,#6b7280)", marginTop:4 }}>{l}</div>
            <div style={{ fontSize:16, fontWeight:700, color:c, marginTop:2 }}>{v}</div>
          </div>
        ))}
      </div>
      ))}

      {/* 7-Day Sales Trend */}
      <div style={{ background:"var(--card,#fff)", borderRadius:"calc(12px * var(--r,1))", padding:16, border:"1px solid var(--line,#e5e7eb)", marginBottom:16 }}>
        <div style={{ fontSize:14, fontWeight:600, marginBottom:14 }}>📅 ຍອດຂາຍ 7 ວັນຫຼ້າສຸດ</div>
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={dayTrend} margin={{ top:4, right:8, left:0, bottom:4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize:11, fill:"#6b7280" }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={v => masked ? "" : v > 0 ? `${(v/1000).toFixed(0)}K` : "0"} tick={{ fontSize:10, fill:"#9ca3af" }} axisLine={false} tickLine={false} width={36} />
            <Tooltip content={<KipTooltip masked={masked} />} />
            <Bar dataKey="ລາຍຮັບ" fill="var(--price,#7c3aed)" radius={[5,5,0,0]} maxBarSize={48} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Peak Hours + Top Products */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16, marginBottom:16 }}>

        {/* Peak Hours */}
        <div style={{ background:"var(--card,#fff)", borderRadius:"calc(12px * var(--r,1))", padding:16, border:"1px solid var(--line,#e5e7eb)" }}>
          <div style={{ fontSize:14, fontWeight:600, marginBottom:14 }}>⏰ ຊົ່ວໂມງຂາຍດີ</div>
          <ResponsiveContainer width="100%" height={165}>
            <BarChart data={hourly} margin={{ top:4, right:4, left:-22, bottom:4 }}>
              <XAxis dataKey="hour" tick={{ fontSize:9, fill:"#9ca3af" }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip content={<KipTooltip masked={masked} />} />
              <Bar dataKey="ລາຍຮັບ" radius={[4,4,0,0]} maxBarSize={30}>
                {hourly.map((entry, i) => (
                  <Cell key={i} fill={entry.ລາຍຮັບ > 0 ? "#f4d03f" : "#e5e7eb"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Top Products */}
        <div style={{ background:"var(--card,#fff)", borderRadius:"calc(12px * var(--r,1))", padding:16, border:"1px solid var(--line,#e5e7eb)" }}>
          <div style={{ fontSize:14, fontWeight:600, marginBottom:14 }}>🏆 ເມນູຂາຍດີ</div>
          {topItems.length === 0
            ? <div style={{ color:"var(--faint,#9ca3af)", textAlign:"center", padding:20, fontSize:13 }}>ຍັງບໍ່ມີ</div>
            : topItems.slice(0,6).map((it, i) => (
                <div key={it.name} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:9 }}>
                  <span style={{ width:20, height:20, borderRadius:"50%", background:i<3?"var(--hi,#f4d03f)":"var(--soft,#f3f4f6)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:700, color:i<3?"var(--ink,#1a1a2e)":"var(--mute,#6b7280)", flexShrink:0 }}>{i+1}</span>
                  <span style={{ fontSize:15 }}>{it.emoji}</span>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{it.name}</div>
                    <div style={{ display:"flex", alignItems:"center", gap:4, marginTop:2 }}>
                      <div style={{ height:4, background:"var(--price,#7c3aed)", borderRadius:2, width:`${(it.qty/topItems[0].qty)*100}%`, minWidth:4 }} />
                      <span style={{ fontSize:10, color:"var(--faint,#9ca3af)", whiteSpace:"nowrap" }}>{it.qty} ຊິ້ນ</span>
                    </div>
                  </div>
                  <div style={{ fontSize:11, fontWeight:700, color:"var(--price,#7c3aed)", whiteSpace:"nowrap" }}>{K(it.rev)}</div>
                </div>
              ))
          }
        </div>
      </div>

      {/* Top Products Bar Chart */}
      {topChartData.length > 0 && (
        <div style={{ background:"var(--card,#fff)", borderRadius:"calc(12px * var(--r,1))", padding:16, border:"1px solid var(--line,#e5e7eb)", marginBottom:16 }}>
          <div style={{ fontSize:14, fontWeight:600, marginBottom:14 }}>📦 ລາຍຮັບຕາມສິນຄ້າ (Top 6)</div>
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={topChartData} margin={{ top:4, right:8, left:0, bottom:4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize:10, fill:"#6b7280" }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={v => masked ? "" : v > 0 ? `${(v/1000).toFixed(0)}K` : "0"} tick={{ fontSize:10, fill:"#9ca3af" }} axisLine={false} tickLine={false} width={36} />
              <Tooltip content={<KipTooltip masked={masked} />} />
              <Bar dataKey="ລາຍຮັບ" radius={[5,5,0,0]} maxBarSize={48}>
                {topChartData.map((_,i) => <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Payment Breakdown */}
      <div style={{ background:"var(--card,#fff)", borderRadius:"calc(12px * var(--r,1))", padding:16, border:"1px solid var(--line,#e5e7eb)", marginBottom:16 }}>
        <div style={{ fontSize:14, fontWeight:600, marginBottom:14 }}>💳 ວິທີຊຳລະ</div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(100px,1fr))", gap:10 }}>
          {PAYMENTS.filter(m=>!m.free).map(m => ({ label:`${m.icon} ${m.lao}`, value:byPay(m.id), color:m.tint }))
            .filter(m=>m.value>0).map(m => {
            const pct = totalRevenue > 0 ? (m.value / totalRevenue * 100) : 0;
            return (
              <div key={m.label} style={{ textAlign:"center", padding:10 }}>
                <div style={{ fontSize:13, marginBottom:6 }}>{m.label}</div>
                <div style={{ fontSize:15, fontWeight:700, color:m.color }}>{K(m.value)}</div>
                <div style={{ fontSize:11, color:"var(--faint,#9ca3af)", marginTop:2 }}>{pct.toFixed(1)}%</div>
                <div style={{ height:5, background:"var(--soft,#f3f4f6)", borderRadius:"calc(3px * var(--r,1))", marginTop:8, overflow:"hidden" }}>
                  <div style={{ height:"100%", background:m.color, borderRadius:"calc(3px * var(--r,1))", width:`${pct}%`, transition:"width 0.5s ease" }} />
                </div>
              </div>
            );
          })}
        </div>
        {dlFee > 0 && (
          <div style={{ marginTop:14, paddingTop:12, borderTop:"1px solid var(--soft,#f3f4f6)", fontSize:13 }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}>
              <span style={{ color:"var(--mute,#6b7280)" }}>🛵 ຂາຍຜ່ານແອັບສົ່ງ / Delivery</span><span>{K(dlGross)}</span>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4, color:"#b91c1c" }}>
              <span>− ຄ່າຄອມ / Commission</span><span>{K(dlFee)}</span>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", fontWeight:700 }}>
              <span>ຮ້ານຈະໄດ້ຮັບ / Payout</span><span>{K(dlPayout)}</span>
            </div>
          </div>
        )}
      </div>

      {/* AI Analysis */}
      <div style={{ background:"var(--bar,#1a1a2e)", borderRadius:"calc(12px * var(--r,1))", padding:20 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
          <div style={{ fontSize:15, fontWeight:600, color:"var(--gold,#f4d03f)" }}>🤖 AI ວິເຄາະ</div>
          <button onClick={getAI} disabled={loadingAI} style={{ padding:"8px 14px", background:"var(--hi,#f4d03f)", color:"var(--ink,#1a1a2e)", border:"none", borderRadius:"calc(8px * var(--r,1))", fontWeight:700, cursor:"pointer", fontSize:13, opacity:loadingAI?0.7:1 }}>
            {loadingAI ? "⏳ ກຳລັງ..." : "✨ ວິເຄາະ"}
          </button>
        </div>
        {aiInsight
          ? <div style={{ fontSize:13, color:"#e5e7eb", lineHeight:1.8, whiteSpace:"pre-wrap" }}>{aiInsight}</div>
          : <div style={{ fontSize:13, color:"var(--nav,#6b7280)", textAlign:"center", padding:"16px 0" }}>ກົດວິເຄາະ ເພື່ອຮັບຄຳແນະນຳ AI</div>
        }
      </div>
    </div>
  );
}

// ============================================================
// DAILY PRODUCTION — what was baked, what sold, what was left
// ============================================================
// The POS already records what sold, per item, per day, so the sheet only ever
// asks for two numbers: made, and left at close. Everything else is derived:
//
//   carried in (yesterday's left − discarded)
//   + made            ← typed
//   = available
//   − sold            ← from the bills
//   = should be left
//   vs left           ← typed (counted at close)
//   = variance        (negative means product went without being rung up)
//
// Discarded is subtracted before carrying forward, so bread that gets binned
// doesn't inflate tomorrow's opening stock while cakes that keep still do.
const localDay = (iso) => { try { return new Date(iso).toLocaleDateString("en-CA"); } catch { return String(iso).slice(0,10); } };

/** Units sold per menu item on one local date. */
function soldOnDate(sales, date) {
  const out = {};
  sales.forEach(s => {
    if (s.voided || s.deleted) return;
    if (localDay(s.date) !== date) return;
    (s.items || []).forEach(i => {
      const k = String(i.id);
      out[k] = (out[k] || 0) + (Number(i.qty) || 0);
    });
  });
  return out;
}

/** Average units sold on the same weekday over the last few weeks. */
function weekdayAverage(sales, itemId, targetDate, weeks = 4) {
  const target = new Date(targetDate + "T00:00:00");
  const totals = [];
  for (let w = 1; w <= weeks; w++) {
    const d = new Date(target); d.setDate(d.getDate() - 7 * w);
    const key = d.toLocaleDateString("en-CA");
    const sold = soldOnDate(sales, key)[String(itemId)] || 0;
    totals.push(sold);
  }
  const seen = totals.filter(n => n > 0);
  if (!seen.length) return null;
  return Math.round(seen.reduce((a, b) => a + b, 0) / seen.length);
}

function ProductionView({ menu, categories, sales, production, onSave }) {
  // Baked goods are what actually get produced in batches; drinks are made to
  // order. Defaults to 🥐 ເຂົ້າໜົມ, but the shop can switch if that changes.
  const [cat,setCat]=useState(()=>stor.get("prodCat","bakery"));
  const pickCat=(c)=>{ setCat(c); stor.set("prodCat",c); setDraft({}); };
  const today = new Date().toLocaleDateString("en-CA");
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState({});          // {itemId: {made,left,discarded}}
  const prevDate = (() => { const d = new Date(date + "T00:00:00"); d.setDate(d.getDate() - 1); return d.toLocaleDateString("en-CA"); })();

  const live = production.filter(p => !p.deleted);
  const rowFor = (d, id) => live.find(p => p.date === d && String(p.itemId) === String(id)) || null;
  const sold = soldOnDate(sales, date);

  // Auto-curated list: made yesterday or today, or sold in the last 7 days.
  const recentlySold = new Set();
  for (let i = 0; i < 7; i++) {
    const d = new Date(date + "T00:00:00"); d.setDate(d.getDate() - i);
    Object.keys(soldOnDate(sales, d.toLocaleDateString("en-CA"))).forEach(k => recentlySold.add(k));
  }
  const tracked = new Set([
    ...live.filter(p => p.date === date || p.date === prevDate).map(p => String(p.itemId)),
    ...recentlySold,
  ]);
  const q = search.trim().toLowerCase();
  const inCat = (m) => cat === "all" || m.cat === cat;
  const rows = menu
    .filter(m => q ? ((m.name||"") + (m.nameLao||"")).toLowerCase().includes(q)
                   : (inCat(m) && tracked.has(String(m.id))))
    .map(m => {
      const prev = rowFor(prevDate, m.id);
      const carryIn = prev ? Math.max(0, (Number(prev.left)||0) - (Number(prev.discarded)||0)) : 0;
      const cur = rowFor(date, m.id);
      const d = draft[m.id] || {};
      const made      = d.made      !== undefined ? d.made      : (cur ? cur.made : "");
      const left      = d.left      !== undefined ? d.left      : (cur ? cur.left : "");
      const discarded = d.discarded !== undefined ? d.discarded : (cur ? cur.discarded : "");
      const s = sold[String(m.id)] || 0;
      const available = carryIn + (Number(made) || 0);
      const should = available - s;
      const hasLeft = String(left) !== "";
      const variance = hasLeft ? (Number(left) || 0) - should : null;
      return { m, carryIn, made, left, discarded, sold: s, available, should, variance,
               suggest: weekdayAverage(sales, m.id, date) };
    })
    .sort((a, b) => (b.sold - a.sold) || String(a.m.name).localeCompare(String(b.m.name)));

  const commit = (m, patch) => {
    const cur = rowFor(date, m.id);
    const d = { ...(draft[m.id] || {}), ...patch };
    const num = (v, fb) => v === "" || v === undefined ? fb : (Number(v) || 0);
    const row = {
      id: `${date}_${m.id}`, date, itemId: String(m.id), itemName: m.name,
      made:      num(d.made,      cur ? cur.made : 0),
      left:      num(d.left,      cur ? cur.left : 0),
      discarded: num(d.discarded, cur ? cur.discarded : 0),
      note: cur ? cur.note : null, deleted: false,
    };
    // Tapping through a row without typing anything shouldn't create a record.
    // An existing row still saves at zero, so a figure can be corrected back down.
    if (!cur && !row.made && !row.left && !row.discarded) return;
    onSave(row);
  };

  const T = rows.reduce((a, r) => ({
    made: a.made + (Number(r.made)||0), sold: a.sold + r.sold,
    left: a.left + (Number(r.left)||0), disc: a.disc + (Number(r.discarded)||0),
    varn: a.varn + (r.variance || 0),
  }), { made:0, sold:0, left:0, disc:0, varn:0 });

  const inp = { width:60, padding:"7px 6px", borderRadius:"calc(7px * var(--r,1))", border:"1px solid var(--line,#e5e7eb)", fontSize:13, textAlign:"right", boxSizing:"border-box" };
  const card = { background:"var(--card,#fff)", borderRadius:"calc(12px * var(--r,1))", padding:16, border:"1px solid var(--line,#e5e7eb)", marginBottom:14 };

  return (
    <div style={{ padding:"20px 24px", fontFamily:"var(--font,'Noto Sans Lao',sans-serif)", background:"var(--page,#f0ece4)", minHeight:"100vh" }}>
      <h1 style={{ margin:"0 0 4px", fontSize:22, fontWeight:700 }}>🍞 ຜະລິດປະຈຳວັນ</h1>
      <div style={{ fontSize:13, color:"var(--mute,#6b7280)", marginBottom:16 }}>Daily production — ໃສ່ແຕ່ “ເຮັດ” ແລະ “ເຫຼືອ”, ທີ່ເຫຼືອຄິດໄລ່ໃຫ້ / you enter made and left, the rest is worked out</div>

      <div style={{ ...card, display:"flex", gap:12, flexWrap:"wrap", alignItems:"center" }}>
        <span style={{ fontSize:13, fontWeight:600 }}>📅 ວັນທີ / Date</span>
        <input type="date" value={date} max={today} onChange={e=>{ setDate(e.target.value); setDraft({}); }} style={{ padding:"8px 10px", borderRadius:"calc(8px * var(--r,1))", border:"1px solid var(--line,#e5e7eb)", fontSize:14 }} />
        <button onClick={()=>{ setDate(today); setDraft({}); }} style={{ padding:"8px 12px", borderRadius:"calc(8px * var(--r,1))", border:"1px solid var(--line,#e5e7eb)", background:"var(--card,#fff)", cursor:"pointer", fontSize:12, fontWeight:600 }}>ມື້ນີ້ / Today</button>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍 ຫາເມນູອື່ນ / find another item" style={{ flex:"1 1 200px", padding:"8px 10px", borderRadius:"calc(8px * var(--r,1))", border:"1px solid var(--line,#e5e7eb)", fontSize:13 }} />
        <div data-cats="prod" style={{ display:"flex", gap:8, flexWrap:"wrap", flexBasis:"100%" }}>
          {[...categories.filter(c=>menu.some(m=>m.cat===c.id)), {id:"all",label:"ທັງໝົດ / All"}].map(c=>(
            <button key={c.id} onClick={()=>pickCat(c.id)} style={{
              minHeight:48, padding:"8px 18px", borderRadius:"calc(24px * var(--r,1))", cursor:"pointer", fontSize:15, fontWeight:cat===c.id?700:600, fontFamily:"inherit",
              border:"none", background:cat===c.id?"var(--bar,#1a1a2e)":"var(--soft,#f3f4f6)", color:cat===c.id?"var(--gold,#f4d03f)":"var(--ink2,#374151)"
            }}>{c.label}</button>
          ))}
        </div>
      </div>

      <div style={{ ...card, display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))", gap:12 }}>
        {[["ເຮັດ / Made", T.made, "#2563eb"], ["ຂາຍ / Sold", T.sold, "#16a34a"],
          ["ເຫຼືອ / Left", T.left, "#d97706"], ["ຖິ້ມ / Binned", T.disc, "#dc2626"],
          ["ຂາດ / Unaccounted", T.varn, T.varn < 0 ? "#dc2626" : "#9ca3af"]].map(([l,v,c])=>(
          <div key={l}><div style={{ fontSize:11, color:"var(--mute,#6b7280)", marginBottom:4 }}>{l}</div>
            <div style={{ fontSize:20, fontWeight:700, color:c }}>{v}</div></div>
        ))}
      </div>

      <div style={{ ...card, padding:0, overflow:"hidden" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ borderCollapse:"collapse", fontSize:12, minWidth:720, width:"100%" }}>
            <thead><tr style={{ background:"var(--softer,#f9fafb)" }}>
              {[["ເມນູ / Item","left"],["ຍົກມາ","right"],["ເຮັດ / Made","right"],["ຂາຍ","right"],["ຄວນເຫຼືອ","right"],["ເຫຼືອຈິງ / Left","right"],["ຖິ້ມ","right"],["ຂາດ","right"]].map(([h,al])=>(
                <th key={h} style={{ padding:"9px 8px", textAlign:al, fontWeight:700, borderBottom:"1px solid var(--line,#e5e7eb)", whiteSpace:"nowrap" }}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {rows.map(r=>(
                <tr key={r.m.id} style={{ borderBottom:"1px solid var(--soft,#f3f4f6)" }}>
                  <td style={{ padding:"6px 8px", minWidth:150 }}>
                    <div style={{ fontWeight:600 }}>{r.m.name}</div>
                    <div style={{ fontSize:10, color:"var(--faint,#9ca3af)" }}>
                      {r.m.nameLao || "—"}{r.suggest!=null && <span style={{ color:"#2563eb" }}> · ແນະນຳ {r.suggest}</span>}
                    </div>
                  </td>
                  <td style={{ padding:"6px 8px", textAlign:"right", color:r.carryIn?"var(--amber,#d97706)":"#d1d5db" }}>{r.carryIn||"—"}</td>
                  <td style={{ padding:"6px 8px", textAlign:"right" }}>
                    <input type="number" min="0" value={r.made} placeholder={r.suggest!=null?String(r.suggest):"0"}
                      onChange={e=>setDraft(d=>({...d,[r.m.id]:{...(d[r.m.id]||{}),made:e.target.value}}))}
                      onBlur={()=>commit(r.m,{})} style={inp} />
                  </td>
                  <td style={{ padding:"6px 8px", textAlign:"right", fontWeight:700, color:"var(--ok,#16a34a)" }}>{r.sold||"—"}</td>
                  <td style={{ padding:"6px 8px", textAlign:"right", color:"var(--mute,#6b7280)" }}>{(Number(r.made)||r.carryIn)?r.should:"—"}</td>
                  <td style={{ padding:"6px 8px", textAlign:"right" }}>
                    <input type="number" min="0" value={r.left} placeholder="0"
                      onChange={e=>setDraft(d=>({...d,[r.m.id]:{...(d[r.m.id]||{}),left:e.target.value}}))}
                      onBlur={()=>commit(r.m,{})} style={inp} />
                  </td>
                  <td style={{ padding:"6px 8px", textAlign:"right" }}>
                    <input type="number" min="0" value={r.discarded} placeholder="0"
                      onChange={e=>setDraft(d=>({...d,[r.m.id]:{...(d[r.m.id]||{}),discarded:e.target.value}}))}
                      onBlur={()=>commit(r.m,{})} style={{ ...inp, width:52 }} />
                  </td>
                  <td style={{ padding:"6px 8px", textAlign:"right", fontWeight:700, whiteSpace:"nowrap",
                        color:r.variance==null?"#d1d5db":r.variance<0?"var(--bad,#dc2626)":r.variance>0?"var(--amber,#d97706)":"var(--ok,#16a34a)" }}>
                    {r.variance==null?"—":(r.variance>0?"+":"")+r.variance}
                  </td>
                </tr>
              ))}
              {rows.length===0&&<tr><td colSpan={8} style={{ padding:24, textAlign:"center", color:"var(--faint,#9ca3af)" }}>
                {search?"ບໍ່ພົບເມນູ / no match":"ຍັງບໍ່ມີລາຍການ — ຄົ້ນຫາເມນູເພື່ອເລີ່ມ / nothing yet, search for an item to start"}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ fontSize:11, color:"var(--faint,#9ca3af)", lineHeight:1.7 }}>
        ຍົກມາ = ເຫຼືອມື້ວານ − ຖິ້ມ · ຄວນເຫຼືອ = ຍົກມາ + ເຮັດ − ຂາຍ · ຂາດ = ເຫຼືອຈິງ − ຄວນເຫຼືອ<br/>
        Carried in = yesterday's left minus binned. Unaccounted is negative when stock went without being rung up.
      </div>
    </div>
  );
}

// ============================================================
// RECIPE COSTING — work out COGS and a selling price (owner only)
// ============================================================
/** One recipe as an A4 sheet. `withCosts` off gives the kitchen copy: the same
 *  ingredients and method with every price removed, so an SOP can be posted on
 *  the wall without publishing the food cost. */
function printRecipe(recipe, calc, cfg, withCosts) {
  const esc = (s) => String(s ?? "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const rows = (recipe.ingredients || []).filter(g => g.name || g.useQty).map((g, i) => {
    const l = calc.lines[i] || { unitCost: 0, lineCost: 0 };
    return `<tr>
      <td>${esc(g.name || "—")}</td>
      <td class="num">${esc(g.useQty || "—")} ${esc(g.unit || "")}</td>
      ${withCosts ? `<td class="num">${esc(g.buyQty)} ${esc(g.unit)} @ ${formatKip(Number(g.buyPrice) || 0)}</td>
      <td class="num">${formatKip(Math.round(l.lineCost))}</td>` : ""}
    </tr>`;
  }).join("");
  const method = String(recipe.note || "").trim();
  printReport(`
    <h1>${esc(recipe.name || "—")}${recipe.nameLao ? ` <span style="color:#666;font-weight:400">· ${esc(recipe.nameLao)}</span>` : ""}</h1>
    <div class="sub">ສູດ & ວິທີເຮັດ / Recipe &amp; method · ໄດ້ ${calc.yieldQty} ຊິ້ນ ຕໍ່ 1 batch · ພິມ ${new Date().toLocaleDateString("en-GB")}</div>
    ${withCosts ? `<div class="cards">
      <div class="card"><div class="k">ຕົ້ນທຶນ/ຊິ້ນ / COGS each</div><div class="v">${formatKip(Math.round(calc.cogs))}</div></div>
      <div class="card"><div class="k">ລາຄາແນະນຳ / Suggested</div><div class="v">${calc.canPrice ? formatKip(calc.suggested) : "—"}</div></div>
      <div class="card"><div class="k">ລາຄາຂາຍ / Price</div><div class="v">${calc.price > 0 ? formatKip(calc.price) : "—"}</div></div>
      <div class="card"><div class="k">ວັດຖຸດິບ % / Food cost</div><div class="v">${calc.price > 0 ? calc.foodCostPct.toFixed(1) + "%" : "—"}</div></div>
    </div>` : ""}
    <table>
      <thead><tr><th>ວັດຖຸດິບ / Ingredient</th><th class="num">ໃຊ້ / Use</th>
      ${withCosts ? `<th class="num">ຊື້ / Buy</th><th class="num">ຕົ້ນທຶນ / Cost</th>` : ""}</tr></thead>
      <tbody>${rows || `<tr><td colspan="${withCosts ? 4 : 2}">—</td></tr>`}</tbody>
      ${withCosts ? `<tfoot><tr><th colspan="3">ລວມຕໍ່ batch / Batch total</th><th class="num">${formatKip(Math.round(calc.batchCost))}</th></tr></tfoot>` : ""}
    </table>
    <h1 style="font-size:16px;margin:18px 0 6px">📝 ວິທີເຮັດ / Method</h1>
    <div style="white-space:pre-wrap;line-height:1.9;font-size:13px;border:1px solid #ccc;border-radius:8px;padding:12px;min-height:120px">${esc(method) || "—"}</div>
    ${withCosts && calc.wastePct > 0 ? `<div class="sub" style="margin-top:12px">ລວມເສຍຫາຍ ${calc.wastePct}% ໃນຕົ້ນທຶນ / includes ${calc.wastePct}% waste allowance</div>` : ""}
  `);
}

function RecipeView({ recipes, menu, costCfg, onSaveRecipe, onDeleteRecipe, onSaveCfg }) {
  const blank={ name:"",nameLao:"",menuItemId:"",yieldQty:1,wastePct:0,price:"",note:"",
                ingredients:[{name:"",unit:"g",buyQty:"",buyPrice:"",useQty:""}] };
  const [edit,setEdit]=useState(null);
  const list=recipes.filter(r=>!r.deleted).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  const cfg={ ...COST_CFG_DEFAULT, ...(costCfg||{}) };

  const inp={ width:"100%",padding:"8px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:13,boxSizing:"border-box" };
  const card={ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:18,border:"1px solid var(--line,#e5e7eb)",marginBottom:16 };
  const lbl={ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 };

  const calc=edit?calcRecipe(edit,cfg):null;
  const setIng=(i,patch)=>setEdit(e=>({ ...e, ingredients:e.ingredients.map((g,n)=>n===i?{...g,...patch}:g) }));
  const addIng=()=>setEdit(e=>({ ...e, ingredients:[...e.ingredients,{name:"",unit:"g",buyQty:"",buyPrice:"",useQty:""}] }));
  const delIng=(i)=>setEdit(e=>({ ...e, ingredients:e.ingredients.filter((_,n)=>n!==i) }));
  const save=()=>{
    if(!edit.name){alert("ໃສ່ຊື່ສູດ / Give the recipe a name");return;}
    onSaveRecipe({ ...edit, id:edit.id||genId(),
      yieldQty:Number(edit.yieldQty)||1, wastePct:Number(edit.wastePct)||0,
      price:edit.price===""?null:Number(edit.price)||0,
      ingredients:edit.ingredients.filter(g=>g.name||g.buyQty||g.useQty) });
    setEdit(null);
  };
  // Linking to a menu item just borrows its current selling price for the check.
  const pickMenu=(id)=>{
    const m=menu.find(x=>String(x.id)===String(id));
    setEdit(e=>({ ...e, menuItemId:id, price:m?String(m.price):e.price, name:e.name||(m?m.name:""), nameLao:e.nameLao||(m?m.nameLao:"") }));
  };

  return (
    <div style={{ padding:"20px 24px",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",background:"var(--page,#f0ece4)",minHeight:"100vh" }}>
      <h1 style={{ margin:"0 0 4px",fontSize:22,fontWeight:700 }}>🧮 ຕົ້ນທຶນເມນູ</h1>
      <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:16 }}>Recipe costing — work out COGS and a selling price. ບໍ່ກ່ຽວກັບຍອດຂາຍ / separate from sales.</div>

      {/* Global assumptions */}
      <div style={{ ...card,display:"flex",gap:12,flexWrap:"wrap",alignItems:"flex-end" }}>
        <div style={{ flex:"1 1 130px" }}>
          <div style={lbl}>ຕົ້ນທຶນຄົງທີ່ / Fixed cost (% ຂອງລາຄາຂາຍ)</div>
          <input type="number" min="0" max="99" value={cfg.fixedPct} onChange={e=>onSaveCfg({...cfg,fixedPct:Number(e.target.value)||0})} style={inp} />
        </div>
        <div style={{ flex:"1 1 130px" }}>
          <div style={lbl}>ກຳໄລເປົ້າໝາຍ / Target profit (%)</div>
          <input type="number" min="0" max="99" value={cfg.profitPct} onChange={e=>onSaveCfg({...cfg,profitPct:Number(e.target.value)||0})} style={inp} />
        </div>
        <div style={{ flex:"1 1 120px" }}>
          <div style={lbl}>ປັດຂຶ້ນເປັນ / Round up to (₭)</div>
          <input type="number" min="1" value={cfg.roundTo} onChange={e=>onSaveCfg({...cfg,roundTo:Number(e.target.value)||1})} style={inp} />
        </div>
        <div style={{ flex:"2 1 260px",fontSize:11,color:"var(--mute,#6b7280)",lineHeight:1.6 }}>
          ລາຄາແນະນຳ = ຕົ້ນທຶນວັດຖຸດິບ ÷ (100% − {cfg.fixedPct}% − {cfg.profitPct}%)<br/>
          Suggested price = COGS ÷ (100% − fixed% − profit%). Fixed cost covers rent, wages and utilities as a share of sales.
        </div>
      </div>

      {!edit && (
        <>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12,flexWrap:"wrap",gap:8 }}>
            <div style={{ fontSize:15,fontWeight:700 }}>ສູດທີ່ບັນທຶກໄວ້ / Saved recipes ({list.length})</div>
            <button onClick={()=>setEdit({...blank})} style={{ padding:"10px 18px",background:"var(--hi,#f4d03f)",color:"var(--ink,#1a1a2e)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>+ ສ້າງສູດໃໝ່</button>
          </div>
          {list.length===0 && <div style={{ ...card,textAlign:"center",color:"var(--faint,#9ca3af)",fontSize:13 }}>ຍັງບໍ່ມີສູດ — ກົດ “ສ້າງສູດໃໝ່”<br/>No recipes yet — start with one item and add its ingredients.</div>}
          {list.map(r=>{
            const c=calcRecipe(r,cfg);
            const ok=c.price>0 && c.profitAmt>0;
            return (
              <div key={r.id} onClick={()=>setEdit({ ...r, price:r.price==null?"":String(r.price), ingredients:r.ingredients.length?r.ingredients:blank.ingredients })}
                style={{ ...card,marginBottom:10,padding:14,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap" }}>
                <div style={{ minWidth:160 }}>
                  <div style={{ fontSize:14,fontWeight:700 }}>{r.name}{r.nameLao?<span style={{ fontWeight:400,color:"var(--mute,#6b7280)" }}> · {r.nameLao}</span>:null}</div>
                  <div style={{ fontSize:11,color:"var(--faint,#9ca3af)" }}>{(r.ingredients||[]).length} ວັດຖຸດິບ · ໄດ້ {r.yieldQty} ຊິ້ນ/batch</div>
                </div>
                <div style={{ display:"flex",gap:16,flexWrap:"wrap",alignItems:"center" }}>
                  <div><div style={lbl}>ຕົ້ນທຶນ/ຊິ້ນ</div><div style={{ fontWeight:700,color:"var(--bad,#dc2626)" }}>{formatKip(Math.round(c.cogs))}</div></div>
                  <div><div style={lbl}>ແນະນຳ</div><div style={{ fontWeight:700,color:"var(--price,#7c3aed)" }}>{c.canPrice?formatKip(c.suggested):"—"}</div></div>
                  <div><div style={lbl}>ຂາຍຈິງ</div><div style={{ fontWeight:700 }}>{c.price>0?formatKip(c.price):"—"}</div></div>
                  {c.price>0&&(
                    <div style={{ padding:"4px 10px",borderRadius:"calc(20px * var(--r,1))",fontSize:11,fontWeight:700,background:ok?"#dcfce7":"#fee2e2",color:ok?"var(--ok,#16a34a)":"var(--bad,#dc2626)",whiteSpace:"nowrap" }}>
                      {ok?"✓":"⚠"} ກຳໄລ {c.profitPctAct.toFixed(0)}%
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </>
      )}

      {edit && (
        <>
          <div style={card}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14,flexWrap:"wrap",gap:8 }}>
              <div style={{ fontSize:15,fontWeight:700 }}>{edit.id?"ແກ້ໄຂສູດ / Edit recipe":"ສູດໃໝ່ / New recipe"}</div>
              <button onClick={()=>setEdit(null)} style={{ padding:"6px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:12 }}>✕ ປິດ</button>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10 }}>
              <div><div style={lbl}>ຊື່ສູດ / Name *</div><input value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})} style={inp} /></div>
              <div><div style={lbl}>ຊື່ລາວ / Lao name</div><input value={edit.nameLao} onChange={e=>setEdit({...edit,nameLao:e.target.value})} style={inp} /></div>
              <div><div style={lbl}>ເຊື່ອມກັບເມນູ / Link to menu</div>
                <select value={edit.menuItemId||""} onChange={e=>pickMenu(e.target.value)} style={inp}>
                  <option value="">— ບໍ່ເຊື່ອມ / none —</option>
                  {menu.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
                </select></div>
              <div><div style={lbl}>ໄດ້ຈຳນວນ / Yield (ຊິ້ນ per batch)</div><input type="number" min="1" value={edit.yieldQty} onChange={e=>setEdit({...edit,yieldQty:e.target.value})} style={inp} /></div>
              <div><div style={lbl}>ເສຍຫາຍ / Waste (%)</div><input type="number" min="0" value={edit.wastePct} onChange={e=>setEdit({...edit,wastePct:e.target.value})} style={inp} /></div>
              <div><div style={lbl}>ລາຄາຂາຍຈິງ / Selling price (₭)</div><input type="number" min="0" value={edit.price} onChange={e=>setEdit({...edit,price:e.target.value})} style={inp} /></div>
            </div>
            <div style={{ marginTop:12 }}>
              <div style={lbl}>📝 ວິທີເຮັດ / Method — ຂຽນເປັນຂັ້ນຕອນ, ພິມອອກເປັນ SOP ໄດ້ / written out, prints as the SOP sheet</div>
              <textarea value={edit.note||""} onChange={e=>setEdit({...edit,note:e.target.value})} rows={8}
                placeholder={"1. ປະສົມແປ້ງກັບນ້ຳ 5 ນາທີ\n2. ພັກໄວ້ 30 ນາທີ\n3. ອົບ 180°C 18 ນາທີ\n\n1. Mix flour and water for 5 min\n2. Rest 30 min\n3. Bake 180°C for 18 min"}
                style={{ ...inp,fontFamily:"inherit",lineHeight:1.7,resize:"vertical",whiteSpace:"pre-wrap" }} />
            </div>
          </div>

          {/* Ingredients */}
          <div style={{ ...card,padding:0,overflow:"hidden" }}>
            <div style={{ padding:"14px 18px",fontSize:15,fontWeight:700,borderBottom:"1px solid var(--soft,#f3f4f6)" }}>🥣 ວັດຖຸດິບ / Ingredients</div>
            <div style={{ overflowX:"auto" }}>
              <table style={{ width:"100%",borderCollapse:"collapse",fontSize:12,minWidth:720 }}>
                <thead><tr style={{ background:"var(--softer,#f9fafb)" }}>
                  {["ວັດຖຸດິບ / Item","ຫົວໜ່ວຍ","ຊື້ຈຳນວນ / Buy qty","ລາຄາຊື້ / Buy price","ລາຄາ/ຫົວໜ່ວຍ","ໃຊ້ / Used","ຕົ້ນທຶນ / Cost",""].map((h,i)=>(
                    <th key={h+i} style={{ padding:"8px 10px",textAlign:i>=2&&i<=6?"right":"left",fontWeight:700,borderBottom:"1px solid var(--line,#e5e7eb)",whiteSpace:"nowrap" }}>{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {edit.ingredients.map((g,i)=>{
                    const l=calc.lines[i]||{unitCost:0,lineCost:0};
                    return (
                      <tr key={i} style={{ borderBottom:"1px solid var(--soft,#f3f4f6)" }}>
                        <td style={{ padding:"6px 10px",minWidth:150 }}><input value={g.name} onChange={e=>setIng(i,{name:e.target.value})} placeholder="ເຊັ່ນ ແປ້ງ / Flour" style={inp} /></td>
                        <td style={{ padding:"6px 10px" }}>
                          <select value={g.unit} onChange={e=>setIng(i,{unit:e.target.value})} style={{ ...inp,width:74 }}>{UNITS.map(u=><option key={u} value={u}>{u}</option>)}</select>
                        </td>
                        <td style={{ padding:"6px 10px" }}><input type="number" min="0" value={g.buyQty} onChange={e=>setIng(i,{buyQty:e.target.value})} placeholder="1000" style={{ ...inp,width:100,textAlign:"right" }} /></td>
                        <td style={{ padding:"6px 10px" }}><input type="number" min="0" value={g.buyPrice} onChange={e=>setIng(i,{buyPrice:e.target.value})} placeholder="25000" style={{ ...inp,width:110,textAlign:"right" }} /></td>
                        <td style={{ padding:"6px 10px",textAlign:"right",color:"var(--mute,#6b7280)",whiteSpace:"nowrap" }}>{l.unitCost?l.unitCost.toLocaleString(undefined,{maximumFractionDigits:2}):"—"} ₭/{g.unit}</td>
                        <td style={{ padding:"6px 10px" }}><input type="number" min="0" value={g.useQty} onChange={e=>setIng(i,{useQty:e.target.value})} placeholder="120" style={{ ...inp,width:90,textAlign:"right" }} /></td>
                        <td style={{ padding:"6px 10px",textAlign:"right",fontWeight:700,whiteSpace:"nowrap" }}>{formatKip(Math.round(l.lineCost))}</td>
                        <td style={{ padding:"6px 10px" }}><button onClick={()=>delIng(i)} style={{ padding:"5px 9px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>✕</button></td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot><tr style={{ background:"var(--softer,#f9fafb)" }}>
                  <td colSpan={6} style={{ padding:"10px",fontWeight:700 }}>ລວມຕໍ່ batch / Batch total</td>
                  <td style={{ padding:"10px",textAlign:"right",fontWeight:700,whiteSpace:"nowrap" }}>{formatKip(Math.round(calc.batchCost))}</td><td/>
                </tr></tfoot>
              </table>
            </div>
            <div style={{ padding:"12px 18px" }}>
              <button onClick={addIng} style={{ padding:"9px 16px",borderRadius:"calc(8px * var(--r,1))",border:"1px dashed var(--line2,#d1d5db)",background:"var(--card,#fff)",cursor:"pointer",fontSize:13,fontWeight:600 }}>+ ເພີ່ມວັດຖຸດິບ / Add ingredient</button>
            </div>
          </div>

          {/* Result */}
          <div style={{ ...card,background:"var(--bar,#1a1a2e)",color:"#fff",border:"none" }}>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:14 }}>
              {[
                ["ຕົ້ນທຶນ/ຊິ້ນ / COGS each", formatKip(Math.round(calc.cogs)), "#fca5a5"],
                ["ລາຄາແນະນຳ / Suggested", calc.canPrice?formatKip(calc.suggested):"⚠ %ສູງເກີນ", "#f4d03f"],
                ["ລາຄາຂາຍຈິງ / Actual", calc.price>0?formatKip(calc.price):"—", "#fff"],
                ["ຕົ້ນທຶນວັດຖຸດິບ / Food cost %", calc.price>0?calc.foodCostPct.toFixed(1)+"%":"—", calc.foodCostPct>0&&calc.foodCostPct<=40?"#86efac":"#fca5a5"],
                ["ກຳໄລ/ຊິ້ນ / Profit each", calc.price>0?formatKip(Math.round(calc.profitAmt)):"—", calc.profitAmt>0?"#86efac":"#fca5a5"],
              ].map(([l,v,c])=>(
                <div key={l}><div style={{ fontSize:11,opacity:0.7,marginBottom:4 }}>{l}</div><div style={{ fontSize:18,fontWeight:700,color:c }}>{v}</div></div>
              ))}
            </div>
            <div style={{ marginTop:14,paddingTop:12,borderTop:"1px solid rgba(255,255,255,0.15)",fontSize:11,opacity:0.75,lineHeight:1.7 }}>
              {formatKip(Math.round(calc.batchCost))} ÷ {calc.yieldQty} ຊິ້ນ{calc.wastePct>0?` + ເສຍຫາຍ ${calc.wastePct}%`:""} = <b>{formatKip(Math.round(calc.cogs))}</b>/ຊິ້ນ
              {calc.canPrice&&<> · ÷ (100% − {calc.fixedPct}% − {calc.profitPct}%) = {formatKip(Math.round(calc.rawPrice))} → ປັດເປັນ <b>{formatKip(calc.suggested)}</b></>}
              {calc.price>0&&<><br/>ຂາຍ {formatKip(calc.price)} − ວັດຖຸດິບ {formatKip(Math.round(calc.cogs))} − ຄົງທີ່ {formatKip(Math.round(calc.fixedShare))} = ກຳໄລ <b>{formatKip(Math.round(calc.profitAmt))}</b> ({calc.profitPctAct.toFixed(1)}%)</>}
            </div>
          </div>

          <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
            <button onClick={save} style={{ flex:1,minWidth:160,padding:14,background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:14 }}>💾 ບັນທຶກສູດ / Save recipe</button>
            <button onClick={()=>printRecipe(edit,calc,cfg,true)} style={{ padding:"14px 18px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13,whiteSpace:"nowrap" }}>🖨️ ພິມ + ຕົ້ນທຶນ</button>
            <button onClick={()=>printRecipe(edit,calc,cfg,false)} title="ສຳລັບຄົວ — ບໍ່ມີລາຄາ" style={{ padding:"14px 18px",background:"var(--card,#fff)",color:"var(--ink,#1a1a2e)",border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13,whiteSpace:"nowrap" }}>🖨️ ພິມ SOP (ບໍ່ມີລາຄາ)</button>
            {edit.id&&<button onClick={()=>{ if(window.confirm(`ລຶບສູດ “${edit.name}”?\n\nDelete this recipe?`)){ onDeleteRecipe(edit.id); setEdit(null); } }} style={{ padding:"14px 20px",background:"#fef2f2",color:"var(--bad,#dc2626)",border:"1px solid #fecaca",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>🗑️ ລຶບ</button>}
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// STAFF — attendance & wages (manager + owner)
// ============================================================
/** Overtime inputs shown when a day is marked ⏱️ OT. Hours are recorded for the
 *  record; the amount is typed in by hand and is what gets added to the wage —
 *  so an hourly figure or a flat day rate both work, whichever the owner uses. */
function OTFields({ e, onChange, inp }) {
  return (
    <div style={{ display:"flex",gap:8,marginTop:8,flexWrap:"wrap" }}>
      <div style={{ flex:"1 1 120px" }}>
        <div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຊົ່ວໂມງ / Hours <span style={{ color:"var(--faint,#9ca3af)" }}>(ບໍ່ບັງຄັບ)</span></div>
        <input type="number" min="0" step="0.5" value={e.otHours??""} onChange={ev=>onChange({ otHours: ev.target.value===""?null:Number(ev.target.value) })} placeholder="ເຊັ່ນ 4" style={{ ...inp,fontSize:13 }} />
      </div>
      <div style={{ flex:"2 1 180px" }}>
        <div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຈຳນວນເງິນທີ່ຈະຈ່າຍ / Amount to pay (₭)</div>
        <input type="number" min="0" value={e.otAmount??""} onChange={ev=>onChange({ otAmount: ev.target.value===""?null:Number(ev.target.value) })} placeholder="ໃສ່ຍອດລວມ / total for this day" style={{ ...inp,fontSize:13,fontWeight:700 }} />
      </div>
    </div>
  );
}

/** One person's day when they are paid by the clock: type in and out, the overtime is
 *  worked out. Managers see the hours; the money line is for the owner only. */
function ShiftLog({ p, e, date, today, shift, workDays, isOwner, inp, onSet }) {
  const logged = !!(e && e.timeIn && e.timeOut), off = !!e && e.status==="dayoff";
  const away = e && !logged && ["dayoff","leave_paid","sick","absent","half"].includes(e.status);
  const [tin,setTin]=useState(logged?e.timeIn:shift.start);
  const [tout,setTout]=useState(logged?e.timeOut:shift.end);
  const [open,setOpen]=useState(false);
  const d = shiftPay(p, shift, workDays, off, tin, tout);
  const saved = logged && e.timeIn===tin && e.timeOut===tout;
  const hourly = p.payType==="hourly", ahead = date>today;
  const save=()=>onSet(off?"dayoff":d.otMins>0?"ot":"work", e?e.reason||"":"", {
    timeIn:tin, timeOut:tout, hours:Math.round(d.mins/60*1e4)/1e4,
    otHours:d.otMins?Math.round(d.otMins/60*1e4)/1e4:null, otAmount:d.extra||null });
  const statusBtn=(on,color)=>({ padding:"9px 12px",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:700,border:"none",background:on?color:"var(--soft,#f3f4f6)",color:on?"#fff":"var(--ink2,#374151)" });
  const lab={ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 };
  const time={ ...inp,fontSize:18,fontWeight:700,height:48,minWidth:0 };
  return (
    <div data-shiftlog={p.id}>
      <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
        <button onClick={()=>{ if(away||off) onSet(null,""); }} style={statusBtn(!away&&!off,"var(--ok,#16a34a)")}>✅ ມາເຮັດວຽກ</button>
        {ATT_STATUS.filter(s=>["dayoff","leave_paid","sick","absent"].includes(s.id)).map(s=>{
          const on=!!e&&e.status===s.id;
          return <button key={s.id} title={s.en} onClick={()=>{ if(on) return; if(logged&&!window.confirm(`ລຶບເວລາ ${e.timeIn}–${e.timeOut} ຂອງ ${p.name} ແລ້ວປ່ຽນເປັນ ${s.label}?\n\nRemove the logged time and change to ${s.en}?`)) return; onSet(s.id,""); }} style={statusBtn(on,s.color)}>{s.label}</button>;
        })}
      </div>
      {off&&!logged&&!open&&!ahead&&<button onClick={()=>setOpen(true)} style={{ marginTop:10,padding:"9px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",color:"var(--ink2,#374151)",cursor:"pointer",fontSize:13,fontWeight:600 }}>+ ມາເຮັດວຽກໃນມື້ພັກ / Worked on this day off</button>}
      {!ahead&&(!away||open)&&(
        <div style={{ marginTop:12 }}>
          <div style={{ display:"flex",gap:8,alignItems:"flex-end",flexWrap:"wrap" }}>
            <label style={{ flex:"1 1 110px",maxWidth:170,minWidth:0 }}><div style={lab}>ເຂົ້າ / In</div><input type="time" aria-label="In" value={tin} onChange={ev=>setTin(ev.target.value)} style={time} /></label>
            <label style={{ flex:"1 1 110px",maxWidth:170,minWidth:0 }}><div style={lab}>ອອກ / Out</div><input type="time" aria-label="Out" value={tout} onChange={ev=>setTout(ev.target.value)} style={time} /></label>
            <button disabled={saved||!d.mins} onClick={save} style={{ flex:"1 1 130px",maxWidth:220,height:48,padding:"0 16px",borderRadius:"calc(8px * var(--r,1))",border:"none",fontSize:14,fontWeight:700,cursor:saved||!d.mins?"default":"pointer",background:saved||!d.mins?"var(--soft,#f3f4f6)":"var(--bar,#1a1a2e)",color:saved?"var(--ok,#16a34a)":!d.mins?"var(--faint,#9ca3af)":"var(--gold,#f4d03f)" }}>{saved?"✓ ບັນທຶກແລ້ວ":"ບັນທຶກເວລາ"}</button>
            {logged&&<button onClick={()=>{ if(window.confirm(`ລຶບເວລາຂອງ ${p.name} ວັນທີ ${date}?\n\nRemove the logged time?`)) onSet(off?"dayoff":null,"",{ timeIn:null,timeOut:null,hours:null,otHours:null,otAmount:null }); }} style={{ height:48,padding:"0 14px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",color:"var(--bad,#dc2626)",cursor:"pointer",fontSize:13,fontWeight:600 }}>ລຶບ</button>}
          </div>
          {d.mins>0&&(
            <div data-shiftsum style={{ marginTop:10,fontSize:13,lineHeight:1.7,color:"var(--ink2,#374151)" }}>
              <b>ເຮັດວຽກ {hoursText(d.mins)}</b>
              {d.std>0&&!hourly&&<span style={{ color:"var(--mute,#6b7280)" }}> (ກຳນົດ {hoursText(d.std)})</span>}
              {d.otMins>0&&<div>ໂອທີ {hoursText(d.otMins)}{isOwner&&<> × {formatKip(Number(shift.otRate)||0)} = <b>{formatKip(d.otPay)}</b></>}</div>}
              {d.offPay>0&&isOwner&&<div>ເຮັດໃນມື້ພັກ: ຄ່າແຮງ {shift.offTimes} ມື້ = <b>{formatKip(d.offPay)}</b></div>}
              {hourly&&isOwner&&<div>{hoursText(d.mins)} × {formatKip(p.rate)} = <b>{formatKip(d.pay)}</b></div>}
              {!hourly&&d.mins<d.std&&<div style={{ color:"var(--amber,#d97706)" }}>ໜ້ອຍກວ່າກຳນົດ {hoursText(d.std-d.mins)} (ບໍ່ຫັກເງິນ) / Short, nothing deducted</div>}
              {d.mins>10*60&&<div style={{ color:"var(--bad,#dc2626)",fontWeight:700 }}>⚠️ ຫຼາຍກວ່າ 10 ຊົ່ວໂມງ, ກວດ AM/PM ກ່ອນ / Over 10 hours, check AM/PM</div>}
            </div>
          )}
        </div>
      )}
      {e&&<input value={e.reason||""} onChange={ev=>onSet(e.status,ev.target.value)} placeholder="ໝາຍເຫດ / Note (optional)" style={{ ...inp,marginTop:10,fontSize:13 }} />}
    </div>
  );
}

function StaffView({ staff, attendance, staffCfg, expenses, role, onSaveStaff, onDeleteStaff, onSetAttendance, onSaveCfg, onPostWages }) {
  const today = localDay(new Date());
  const isOwner = role==="owner";   // managers record attendance; pay data is owner-only
  const [tab,setTab]=useState("attend");
  const [day,setDay]=useState(today);
  const [month,setMonth]=useState(today.slice(0,7));
  const [edit,setEdit]=useState(null);      // staff being added/edited
  const [cell,setCell]=useState(null);      // { staffId, date } tapped in the calendar
  const blank={ name:"",nameLao:"",position:"",payType:"monthly",rate:"",dailyHours:8,active:true };
  const [yy,mm]=month.split("-").map(Number);
  const monthDays=Array.from({length:new Date(yy,mm,0).getDate()},(_,i)=>i+1);

  const people = staff.filter(s=>!s.deleted).sort((a,b)=>(b.active?1:0)-(a.active?1:0)||String(a.name).localeCompare(String(b.name)));
  const activePeople = people.filter(s=>s.active);
  const live = attendance.filter(a=>!a.deleted);
  const entryFor = (sid,d) => live.find(a=>a.staffId===sid&&a.date===d) || null;
  const workDays = Number(staffCfg.workDays)||STAFF_CFG_DEFAULT.workDays;

  const shiftOf = (sid) => (staffCfg.shifts||{})[sid] || null;

  const inp={ width:"100%",padding:"8px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:14,boxSizing:"border-box" };
  const card={ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:18,border:"1px solid var(--line,#e5e7eb)",marginBottom:16 };
  const shiftLog=(p,date,e)=><ShiftLog key={`${p.id}_${date}_${e?`${e.status}${e.timeIn}${e.timeOut}`:""}`} p={p} e={e} date={date} today={today} shift={shiftOf(p.id)} workDays={workDays} isOwner={isOwner} inp={inp} onSet={(status,reason,extra)=>onSetAttendance(p.id,date,status,reason,extra)} />;

  // ── wages for the selected month ──
  const monthRows = activePeople.map(p=>{
    const ent = live.filter(a=>a.staffId===p.id && a.date.startsWith(month));
    return { p, ent, ...calcWage(p, ent, workDays, shiftOf(p.id)) };
  });
  const wageTotal = monthRows.reduce((s,r)=>s+r.amount,0);
  const postedId = `wages-${month}`;
  const posted = expenses.find(e=>e.id===postedId && !e.deleted) || null;

  const saveStaff=()=>{
    if(!edit.name||!String(edit.rate).length){alert("ໃສ່ຊື່ ແລະ ອັດຕາຄ່າຈ້າງ / Enter a name and a pay rate");return;}
    const { shift, ...rest } = edit, id = edit.id||genId();
    if(shift&&!shiftMins(shift.start,shift.end)){alert("ໃສ່ເວລາເຂົ້າ ແລະ ເວລາອອກ / Enter the start and finish time");return;}
    if(shift&&edit.payType!=="hourly"&&!(Number(shift.otRate)>0)){alert("ໃສ່ຄ່າໂອທີຕໍ່ຊົ່ວໂມງ / Enter the overtime pay per hour");return;}
    onSaveStaff({ ...rest, id, rate:Number(edit.rate)||0, dailyHours:Number(edit.dailyHours)||8 });
    if(shift||shiftOf(id)){
      const shifts={ ...(staffCfg.shifts||{}) };
      if(shift) shifts[id]={ start:shift.start,end:shift.end,otRate:Number(shift.otRate)||0,offTimes:shift.offTimes===""?0:Number(shift.offTimes)||0 }; else delete shifts[id];
      onSaveCfg({ ...staffCfg, shifts });
    }
    setEdit(null);
  };

  // Full month record for checking. The manager's copy is attendance only — pay
  // type, deductions and wages are stripped out, since managers never see the
  // 👤 ລາຍຊື່ / 💰 ຄ່າແຮງ tabs either.
  const printAttendance=()=>{
    const esc=(s)=>String(s??"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
    const cols=ATT_STATUS.map(s=>s.id);
    const summary=monthRows.map(r=>{
      const worked=monthDays.length-Object.values(r.counts).reduce((a,b)=>a+b,0);
      return `<tr><td>${esc(r.p.name)}${r.p.nameLao?` <span style="color:#666">· ${esc(r.p.nameLao)}</span>`:""}</td>
        <td>${esc(r.p.position||"—")}</td>
        ${isOwner?`<td>${r.p.payType==="monthly"?"ເດືອນ":r.p.payType==="daily"?"ວັນ":"ຊົ່ວໂມງ"}</td>`:""}
        <td class="num">${worked}</td>
        ${cols.map(c=>`<td class="num">${r.counts[c]||"—"}</td>`).join("")}
        ${isOwner?`<td class="num">${r.deduction>0?"−"+formatKip(Math.round(r.deduction)):"—"}</td>
        <td class="num">${r.ot>0?"+"+formatKip(Math.round(r.ot)):"—"}</td>
        <td class="num"><b>${formatKip(r.amount)}</b></td>`:""}</tr>`;
    }).join("");
    const detail=live.filter(a=>a.date.startsWith(month))
      .sort((a,b)=>a.date.localeCompare(b.date)||String(a.staffId).localeCompare(String(b.staffId)))
      .map(a=>{
        const p=people.find(x=>x.id===a.staffId), s=attInfo(a.status);
        return `<tr><td>${esc(a.date)}</td><td>${esc(p?p.name:a.staffId)}</td><td>${esc(s?`${s.label} / ${s.en}`:a.status)}${a.timeIn&&a.timeOut?` · ${esc(a.timeIn)}–${esc(a.timeOut)} (${hoursText(shiftMins(a.timeIn,a.timeOut))})`:""}</td><td>${esc(a.reason||"—")}</td></tr>`;
      }).join("");
    printReport(`
      <h1>👥 ບັນທຶກພະນັກງານ / Staff attendance record</h1>
      <div class="sub">${esc(month)} · ພິມ ${new Date().toLocaleString("en-GB")}${isOwner?` · ວັນເຮັດວຽກ/ເດືອນ ${workDays}`:""}</div>
      <div class="cards">
        <div class="card"><div class="k">ພະນັກງານ / Staff</div><div class="v">${monthRows.length}</div></div>
        <div class="card"><div class="k">ຂາດງານ / Absent days</div><div class="v">${monthRows.reduce((s,r)=>s+(r.counts.absent||0),0)}</div></div>
        <div class="card"><div class="k">ມື້ພັກ / Days off</div><div class="v">${monthRows.reduce((s,r)=>s+(r.counts.dayoff||0),0)}</div></div>
        ${isOwner?`<div class="card"><div class="k">ລວມຄ່າແຮງ / Total wages</div><div class="v">${formatKip(wageTotal)}</div></div>`:""}
      </div>
      <table>
        <thead><tr><th>ພະນັກງານ / Staff</th><th>ຕຳແໜ່ງ</th>${isOwner?"<th>ປະເພດ</th>":""}<th class="num">ມາເຮັດວຽກ</th>
        ${ATT_STATUS.map(s=>`<th class="num">${s.short}</th>`).join("")}
        ${isOwner?`<th class="num">ຫັກ / Deduct</th><th class="num">ຄ່າ OT / OT pay</th><th class="num">ຈ່າຍ / Pay</th>`:""}</tr></thead>
        <tbody>${summary||`<tr><td colspan="${(isOwner?6:3)+ATT_STATUS.length}">—</td></tr>`}</tbody>
        ${isOwner?`<tfoot><tr><th colspan="${4+ATT_STATUS.length}">ລວມ / Total</th><th class="num">${formatKip(Math.round(monthRows.reduce((s,r)=>s+r.deduction,0)))}</th><th class="num">${formatKip(Math.round(monthRows.reduce((s,r)=>s+r.ot,0)))}</th><th class="num">${formatKip(wageTotal)}</th></tr></tfoot>`:""}
      </table>
      <h1 style="font-size:16px;margin:18px 0 6px">ລາຍລະອຽດ / Every recorded exception</h1>
      <div class="sub">ວັນທີ່ບໍ່ມີໃນລາຍການນີ້ = ມາເຮັດວຽກປົກກະຕິ · Any date not listed = worked as normal</div>
      <table>
        <thead><tr><th>ວັນທີ / Date</th><th>ພະນັກງານ / Staff</th><th>ສະຖານະ / Status</th><th>ເຫດຜົນ / Reason</th></tr></thead>
        <tbody>${detail||`<tr><td colspan="4">ບໍ່ມີ — ທຸກຄົນມາເຮັດວຽກຄົບ / none — full attendance</td></tr>`}</tbody>
      </table>
      ${ATT_STATUS.map(s=>`<span style="margin-right:14px;font-size:11px;color:#555"><b>${s.short}</b> = ${s.label} / ${s.en}</span>`).join("")}
    `);
  };

  return (
    <div style={{ padding:"20px 24px",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",background:"var(--page,#f0ece4)",minHeight:"100vh" }}>
      <h1 style={{ margin:"0 0 4px",fontSize:22,fontWeight:700 }}>👥 ພະນັກງານ</h1>
      <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:16 }}>Staff attendance &amp; wages — {activePeople.length} ຄົນເຮັດວຽກ / active</div>

      <div style={{ display:"flex",gap:4,marginBottom:16,background:"var(--card,#fff)",padding:4,borderRadius:"calc(10px * var(--r,1))",width:"fit-content",flexWrap:"wrap" }}>
        {[["attend","📋 ບັນທຶກ"],["cal","📅 ປະຕິທິນ"],...(isOwner?[["people","👤 ລາຍຊື່"],["wages","💰 ຄ່າແຮງ"]]:[])].map(([v,l])=>(
          <button key={v} onClick={()=>setTab(v)} style={{ padding:"8px 14px",borderRadius:"calc(8px * var(--r,1))",border:"none",cursor:"pointer",background:tab===v?"var(--bar,#1a1a2e)":"transparent",color:tab===v?"var(--gold,#f4d03f)":"var(--ink2,#374151)",fontWeight:tab===v?700:500,fontSize:13 }}>{l}</button>
        ))}
      </div>

      {/* ── ATTENDANCE: pick a day, mark only the exceptions ── */}
      {tab==="attend"&&(
        <>
          <div style={{ ...card,display:"flex",alignItems:"center",gap:10,flexWrap:"wrap" }}>
            <span style={{ fontSize:13,fontWeight:600 }}>📅 ວັນທີ / Date</span>
            <input type="date" value={day} max={today} onChange={e=>setDay(e.target.value)} style={{ ...inp,width:"auto" }} />
            <button onClick={()=>setDay(today)} style={{ padding:"8px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:12,fontWeight:600 }}>ມື້ນີ້ / Today</button>
            <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",flexBasis:"100%",lineHeight:1.5 }}>ບໍ່ຕ້ອງໝາຍຄົນມາເຮັດວຽກ — ໝາຍສະເພາະຄົນຂາດ/ພັກ · Everyone counts as present. Only mark the exceptions.</div>
          </div>

          {activePeople.length===0 && <div style={{ ...card,textAlign:"center",color:"var(--faint,#9ca3af)",fontSize:13 }}>ຍັງບໍ່ມີພະນັກງານ — ເພີ່ມທີ່ແທັບ 👤 ລາຍຊື່<br/>No staff yet — add them in the 👤 list tab.</div>}

          {activePeople.map(p=>{
            const e = entryFor(p.id, day);
            const st = e ? attInfo(e.status) : null;
            return (
              <div key={p.id} style={{ ...card,marginBottom:10,padding:14,borderLeft:`4px solid ${st?st.color:"#16a34a"}` }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:10 }}>
                  <div>
                    <div style={{ fontSize:14,fontWeight:700 }}>{p.name}{p.nameLao?<span style={{ fontWeight:400,color:"var(--mute,#6b7280)" }}> · {p.nameLao}</span>:null}</div>
                    <div style={{ fontSize:11,color:"var(--faint,#9ca3af)" }}>{p.position||"—"}</div>
                  </div>
                  <div style={{ fontSize:12,fontWeight:700,color:st?st.color:shiftOf(p.id)?"var(--mute,#6b7280)":"var(--ok,#16a34a)" }}>{st?`${st.label} / ${st.en}`:shiftOf(p.id)?"ຍັງບໍ່ບັນທຶກເວລາ / No time yet":"✅ ມາເຮັດວຽກ / Present"}</div>
                </div>
                {shiftOf(p.id)?shiftLog(p,day,e):<>
                <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
                  <button onClick={()=>onSetAttendance(p.id,day,null,"")} title="Present" style={{ padding:"9px 12px",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:700,border:"none",background:!st?"var(--ok,#16a34a)":"var(--soft,#f3f4f6)",color:!st?"#fff":"var(--ink2,#374151)" }}>✅ ມາເຮັດວຽກ</button>
                  {ATT_STATUS.map(s=>(
                    <button key={s.id} onClick={()=>onSetAttendance(p.id,day,s.id,e&&e.status===s.id?(e.reason||""):"")} title={s.en} style={{ padding:"9px 12px",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:700,border:"none",background:st&&st.id===s.id?s.color:"var(--soft,#f3f4f6)",color:st&&st.id===s.id?"#fff":"var(--ink2,#374151)" }}>{s.label}</button>
                  ))}
                </div>
                {st && (
                  <>
                    <input value={e.reason||""} onChange={ev=>onSetAttendance(p.id,day,e.status,ev.target.value)} placeholder={st.ot?"ເຫດຜົນ ເຊັ່ນ ວັນອາທິດ/ວັນພັກ · Reason e.g. Sunday / holiday":"ເຫດຜົນ / Reason (optional)"} style={{ ...inp,marginTop:10,fontSize:13 }} />
                    {st.ot&&<OTFields e={e} onChange={x=>onSetAttendance(p.id,day,e.status,e.reason||"",x)} inp={inp} />}
                  </>
                )}
                </>}
              </div>
            );
          })}
        </>
      )}

      {/* ── CALENDAR: whole month at a glance; tap any cell to record or fix it ── */}
      {tab==="cal"&&(
        <>
          <div style={{ ...card,display:"flex",alignItems:"center",gap:12,flexWrap:"wrap" }}>
            <span style={{ fontSize:13,fontWeight:600 }}>🗓️ ເດືອນ / Month</span>
            <input type="month" value={month} onChange={e=>{setMonth(e.target.value);setCell(null);}} style={{ ...inp,width:"auto" }} />
            <button onClick={printAttendance} style={{ padding:"9px 14px",borderRadius:"calc(8px * var(--r,1))",border:"none",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",cursor:"pointer",fontSize:13,fontWeight:700 }}>🖨️ ພິມລາຍງານ / Print record</button>
            <div style={{ display:"flex",gap:10,flexWrap:"wrap",flexBasis:"100%",marginTop:4 }}>
              <span style={{ fontSize:11,color:"var(--mute,#6b7280)",display:"flex",alignItems:"center",gap:4 }}><i style={{ width:14,height:14,borderRadius:"calc(3px * var(--r,1))",background:"#dcfce7",border:"1px solid #86efac",display:"inline-block" }} /> ມາເຮັດວຽກ / Present</span>
              {activePeople.some(p=>shiftOf(p.id))&&<span style={{ fontSize:11,color:"var(--mute,#6b7280)",display:"flex",alignItems:"center",gap:4 }}><i style={{ width:14,height:14,borderRadius:"calc(3px * var(--r,1))",background:"#fde68a",display:"inline-block" }} /> ຍັງບໍ່ບັນທຶກເວລາ / No time yet</span>}
              {ATT_STATUS.map(s=>(
                <span key={s.id} style={{ fontSize:11,color:"var(--mute,#6b7280)",display:"flex",alignItems:"center",gap:4 }}>
                  <i style={{ width:14,height:14,borderRadius:"calc(3px * var(--r,1))",background:s.color,color:"#fff",fontSize:8,fontWeight:700,display:"inline-flex",alignItems:"center",justifyContent:"center" }}>{s.short}</i>{s.label}
                </span>
              ))}
            </div>
          </div>

          <div style={{ ...card,padding:0,overflow:"hidden" }}>
            <div style={{ overflowX:"auto" }}>
              <table style={{ borderCollapse:"collapse",fontSize:11 }}>
                <thead>
                  <tr>
                    <th style={{ position:"sticky",left:0,background:"var(--softer,#f9fafb)",zIndex:2,padding:"8px 10px",textAlign:"left",borderBottom:"1px solid var(--line,#e5e7eb)",borderRight:"1px solid var(--line,#e5e7eb)",minWidth:130,fontSize:12 }}>ພະນັກງານ</th>
                    {monthDays.map(d=>{
                      const dow=new Date(`${month}-${String(d).padStart(2,"0")}T00:00:00`).getDay();
                      const wknd=dow===0;
                      return (
                        <th key={d} style={{ padding:"4px 0",width:26,minWidth:26,textAlign:"center",borderBottom:"1px solid var(--line,#e5e7eb)",fontWeight:600,color:wknd?"var(--bad,#dc2626)":"var(--mute,#6b7280)",background:wknd?"#fef2f2":"var(--softer,#f9fafb)" }}>
                          <div style={{ fontSize:9,fontWeight:700,opacity:wknd?1:0.65,lineHeight:1.2 }}>{DOW[dow]}</div>
                          <div style={{ lineHeight:1.2 }}>{d}</div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {activePeople.map(p=>(
                    <tr key={p.id}>
                      <td style={{ position:"sticky",left:0,background:"var(--card,#fff)",zIndex:1,padding:"6px 10px",borderBottom:"1px solid var(--soft,#f3f4f6)",borderRight:"1px solid var(--line,#e5e7eb)",whiteSpace:"nowrap",fontSize:12 }}>
                        <div style={{ fontWeight:600 }}>{p.name}</div>
                        <div style={{ fontSize:10,color:"var(--faint,#9ca3af)" }}>{p.position||"—"}</div>
                      </td>
                      {monthDays.map(d=>{
                        const date=`${month}-${String(d).padStart(2,"0")}`;
                        const e=entryFor(p.id,date), st=e?attInfo(e.status):null;
                        const isSel=cell&&cell.staffId===p.id&&cell.date===date;
                        const future=date>today;
                        return (
                          <td key={d} style={{ padding:1,borderBottom:"1px solid var(--soft,#f3f4f6)",textAlign:"center" }}>
                            <button onClick={()=>setCell(isSel?null:{staffId:p.id,date})} title={`${p.name} · ${date}${st?` · ${st.en}`:""}${e&&e.timeIn&&e.timeOut?` · ${e.timeIn}–${e.timeOut}`:""}${e&&e.reason?` · ${e.reason}`:""}`}
                              style={{ width:24,height:24,borderRadius:"calc(4px * var(--r,1))",cursor:"pointer",fontSize:8,fontWeight:700,lineHeight:1,padding:0,
                                border:isSel?"2px solid var(--bar,#1a1a2e)":"1px solid transparent",
                                background:st?st.color:(future?"var(--softer,#f9fafb)":shiftOf(p.id)?"#fde68a":"#dcfce7"), color:st?"#fff":"#86efac" }}>
                              {st?st.short:""}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {activePeople.length===0&&<tr><td colSpan={monthDays.length+1} style={{ padding:24,textAlign:"center",color:"var(--faint,#9ca3af)" }}>ຍັງບໍ່ມີພະນັກງານ / No active staff</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {/* Inline editor for the tapped cell */}
          {cell&&(()=>{
            const p=activePeople.find(x=>x.id===cell.staffId); if(!p) return null;
            const e=entryFor(cell.staffId,cell.date), st=e?attInfo(e.status):null;
            return (
              <div style={{ ...card,border:"2px solid var(--bar,#1a1a2e)" }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8,marginBottom:10 }}>
                  <div style={{ fontSize:14,fontWeight:700 }}>{p.name} · {cell.date}</div>
                  <button onClick={()=>setCell(null)} style={{ padding:"4px 10px",borderRadius:"calc(6px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:12 }}>✕ ປິດ</button>
                </div>
                {shiftOf(p.id)?shiftLog(p,cell.date,e):<>
                <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
                  <button onClick={()=>onSetAttendance(p.id,cell.date,null,"")} style={{ padding:"9px 12px",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",fontSize:12,fontWeight:700,border:"none",background:!st?"var(--ok,#16a34a)":"var(--soft,#f3f4f6)",color:!st?"#fff":"var(--ink2,#374151)" }}>✅ ມາເຮັດວຽກ</button>
                  {ATT_STATUS.map(s=>(
                    <button key={s.id} onClick={()=>onSetAttendance(p.id,cell.date,s.id,e&&e.status===s.id?(e.reason||""):"")} style={{ padding:"9px 12px",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",fontSize:12,fontWeight:700,border:"none",background:st&&st.id===s.id?s.color:"var(--soft,#f3f4f6)",color:st&&st.id===s.id?"#fff":"var(--ink2,#374151)" }}>{s.label}</button>
                  ))}
                </div>
                {st&&<input value={e.reason||""} onChange={ev=>onSetAttendance(p.id,cell.date,e.status,ev.target.value)} placeholder={st.ot?"ເຫດຜົນ ເຊັ່ນ ວັນອາທິດ/ວັນພັກ · Reason e.g. Sunday / holiday":"ເຫດຜົນ / Reason (optional)"} style={{ ...inp,marginTop:10,fontSize:13 }} />}
                {st&&st.ot&&<OTFields e={e} onChange={x=>onSetAttendance(p.id,cell.date,e.status,e.reason||"",x)} inp={inp} />}
                </>}
              </div>
            );
          })()}
        </>
      )}

      {/* ── STAFF LIST ── */}
      {tab==="people"&&isOwner&&(
        <>
          <div style={{ display:"flex",justifyContent:"flex-end",marginBottom:12 }}>
            <button onClick={()=>setEdit({...blank})} style={{ padding:"10px 18px",background:"var(--hi,#f4d03f)",color:"var(--ink,#1a1a2e)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>+ ເພີ່ມພະນັກງານ</button>
          </div>

          {edit && (
            <div style={{ ...card,border:"2px solid var(--hi,#f4d03f)" }}>
              <div style={{ fontSize:14,fontWeight:700,marginBottom:12 }}>{edit.id?"ແກ້ໄຂ / Edit":"ເພີ່ມໃໝ່ / New staff"}</div>
              <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:10 }}>
                <div><div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຊື່ / Name *</div><input value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})} style={inp} /></div>
                <div><div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຊື່ລາວ / Lao name</div><input value={edit.nameLao} onChange={e=>setEdit({...edit,nameLao:e.target.value})} style={inp} /></div>
                <div><div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຕຳແໜ່ງ / Position</div><input value={edit.position} onChange={e=>setEdit({...edit,position:e.target.value})} style={inp} /></div>
                <div><div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>ປະເພດຄ່າຈ້າງ / Pay type</div>
                  <select value={edit.payType} onChange={e=>setEdit({...edit,payType:e.target.value})} style={inp}>{PAY_TYPES.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></div>
                <div><div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>{edit.payType==="monthly"?"ເງິນເດືອນ / Salary":edit.payType==="daily"?"ຕໍ່ວັນ / Per day":"ຕໍ່ຊົ່ວໂມງ / Per hour"} (₭) *</div>
                  <input type="number" value={edit.rate} onChange={e=>setEdit({...edit,rate:e.target.value})} style={inp} /></div>
                {edit.payType==="hourly"&&!edit.shift&&(
                  <div><div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຊົ່ວໂມງ/ວັນ / Hours per day</div><input type="number" value={edit.dailyHours} onChange={e=>setEdit({...edit,dailyHours:e.target.value})} style={inp} /></div>
                )}
              </div>
              <label style={{ display:"flex",alignItems:"center",gap:8,marginTop:12,fontSize:13,cursor:"pointer" }}>
                <input type="checkbox" data-shifton checked={!!edit.shift} onChange={e=>setEdit({...edit,shift:e.target.checked?{...SHIFT_BLANK}:null})} /> ບັນທຶກເວລາເຂົ້າ-ອອກ ແລະ ໂອທີ / Log start and finish time
              </label>
              {edit.shift&&(
                <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",alignItems:"end",gap:10,marginTop:10,padding:12,background:"var(--softer,#f9fafb)",borderRadius:"calc(8px * var(--r,1))" }}>
                  {[["start","ເວລາເຂົ້າ / Starts","time"],["end","ເວລາອອກ / Finishes","time"],...(edit.payType==="hourly"?[]:[["otRate","ໂອທີຕໍ່ຊົ່ວໂມງ / Overtime per hour (₭) *","number"],["offTimes","ເຮັດໃນມື້ພັກ ຈ່າຍຈັກມື້ / Day off worked: days of pay","number"]])].map(([k,l,t])=>(
                    <label key={k} style={{ minWidth:0 }}><div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:4 }}>{l}</div><input type={t} min={t==="number"?0:undefined} data-shift={k} value={edit.shift[k]??""} onChange={e=>setEdit({...edit,shift:{...edit.shift,[k]:e.target.value}})} style={inp} /></label>
                  ))}
                  <div style={{ gridColumn:"1/-1",fontSize:12,color:"var(--mute,#6b7280)",lineHeight:1.5 }}>{edit.payType==="hourly"?"ຈ່າຍສະເພາະຊົ່ວໂມງທີ່ບັນທຶກ / Only the logged hours are paid.":`ກຳນົດ ${hoursText(shiftMins(edit.shift.start,edit.shift.end))} ຕໍ່ມື້, ເກີນນັ້ນແມ່ນໂອທີ / ${hoursText(shiftMins(edit.shift.start,edit.shift.end))} a day, anything beyond is overtime.`}</div>
                </div>
              )}
              <label style={{ display:"flex",alignItems:"center",gap:8,marginTop:12,fontSize:13,cursor:"pointer" }}>
                <input type="checkbox" checked={edit.active} onChange={e=>setEdit({...edit,active:e.target.checked})} /> ຍັງເຮັດວຽກຢູ່ / Currently employed
              </label>
              <div style={{ display:"flex",gap:8,marginTop:14 }}>
                <button onClick={saveStaff} style={{ flex:1,padding:12,background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>ບັນທຶກ / Save</button>
                <button onClick={()=>setEdit(null)} style={{ padding:"12px 18px",background:"var(--card,#fff)",border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer",fontWeight:600 }}>ຍົກເລີກ</button>
              </div>
            </div>
          )}

          {people.map(p=>(
            <div key={p.id} style={{ ...card,marginBottom:10,padding:14,display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",opacity:p.active?1:0.55 }}>
              <div>
                <div style={{ fontSize:14,fontWeight:700 }}>{p.name}{p.nameLao?<span style={{ fontWeight:400,color:"var(--mute,#6b7280)" }}> · {p.nameLao}</span>:null}{!p.active&&<span style={{ fontSize:11,color:"var(--bad,#dc2626)",marginLeft:8 }}>ອອກແລ້ວ / inactive</span>}</div>
                <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginTop:2 }}>{p.position||"—"} · {(PAY_TYPES.find(t=>t.id===p.payType)||PAY_TYPES[0]).label} · {formatKip(p.rate)}{p.payType==="hourly"?"/ຊມ":p.payType==="daily"?"/ວັນ":"/ເດືອນ"}{shiftOf(p.id)?` · ${shiftOf(p.id).start}–${shiftOf(p.id).end}${p.payType==="hourly"?"":` · OT ${formatKip(shiftOf(p.id).otRate)}/ຊມ`}`:""}</div>
              </div>
              <div style={{ display:"flex",gap:6 }}>
                <button onClick={()=>setEdit({...p,rate:String(p.rate),shift:shiftOf(p.id)})} style={{ padding:"8px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:12 }}>✏️</button>
                {role==="owner"&&<button onClick={()=>{ if(window.confirm(`ລຶບ ${p.name} ຖາວອນ? ປະຫວັດການມາເຮັດວຽກຈະຫາຍໄປນຳ.\n\nPermanently remove ${p.name}? Their attendance history goes too.\n\nTip: untick "Currently employed" instead to keep the records.`)) onDeleteStaff(p.id); }} style={{ padding:"8px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid #fecaca",background:"#fef2f2",color:"var(--bad,#dc2626)",cursor:"pointer",fontSize:12 }}>🗑️</button>}
              </div>
            </div>
          ))}
        </>
      )}

      {/* ── WAGES ── */}
      {tab==="wages"&&isOwner&&(
        <>
          <div style={{ ...card,display:"flex",alignItems:"center",gap:12,flexWrap:"wrap" }}>
            <span style={{ fontSize:13,fontWeight:600 }}>🗓️ ເດືອນ / Month</span>
            <input type="month" value={month} onChange={e=>setMonth(e.target.value)} style={{ ...inp,width:"auto" }} />
            <span style={{ fontSize:13,fontWeight:600,marginLeft:8 }}>ວັນເຮັດວຽກ/ເດືອນ</span>
            <input type="number" min="1" max="31" value={workDays} onChange={e=>onSaveCfg({...staffCfg,workDays:Number(e.target.value)||26})} style={{ ...inp,width:80 }} />
            <button onClick={printAttendance} style={{ padding:"9px 14px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:12,fontWeight:700 }}>🖨️ ພິມລາຍງານ / Print</button>
            <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",flexBasis:"100%",lineHeight:1.5 }}>ຫັກເງິນຂາດງານ = ເງິນເດືອນ ÷ {workDays} ຕໍ່ມື້ · Unpaid days deduct salary ÷ {workDays}. Paid leave, sick leave and late lose nothing.</div>
          </div>

          <div style={{ ...card,padding:0,overflow:"hidden" }}>
            <div style={{ overflowX:"auto" }}>
              <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13,minWidth:560 }}>
                <thead><tr style={{ background:"var(--softer,#f9fafb)" }}>
                  
  {["ພະນັກງານ / Staff","ປະເພດ","ຂາດ/ພັກ","ຫັກ / Deduction","OT","ຈ່າຍ / Pay"].map((h,i)=>(
                    <th key={h} style={{ padding:"10px 12px",textAlign:i>2?"right":"left",fontWeight:700,borderBottom:"1px solid var(--line,#e5e7eb)",whiteSpace:"nowrap" }}>{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {monthRows.map(r=>(
                    <tr key={r.p.id} style={{ borderBottom:"1px solid var(--soft,#f3f4f6)" }}>
                      <td style={{ padding:"10px 12px" }}><div style={{ fontWeight:600 }}>{r.p.name}</div><div style={{ fontSize:11,color:"var(--faint,#9ca3af)" }}>{r.p.position||"—"}</div></td>
                      <td style={{ padding:"10px 12px",fontSize:11,color:"var(--mute,#6b7280)" }}>{r.p.payType==="monthly"?"ເດືອນ":r.p.payType==="daily"?"ວັນ":"ຊົ່ວໂມງ"}<div style={{ color:"var(--faint,#9ca3af)" }}>{formatKip(r.p.rate)}</div></td>
                      <td style={{ padding:"10px 12px",fontSize:11 }}>
                        {Object.keys(r.counts).length===0 ? <span style={{ color:"var(--ok,#16a34a)" }}>ຄົບ / full</span> :
                          Object.entries(r.counts).map(([k,n])=>{ const s=attInfo(k); return <span key={k} style={{ display:"inline-block",marginRight:6,color:s.color,whiteSpace:"nowrap" }}>{s.label.split(" ")[0]}{n}</span>; })}
                      </td>
                      <td style={{ padding:"10px 12px",textAlign:"right",color:r.deduction>0?"var(--bad,#dc2626)":"var(--faint,#9ca3af)",whiteSpace:"nowrap" }}>{r.deduction>0?"−"+formatKip(Math.round(r.deduction)):"—"}</td>
                      <td style={{ padding:"10px 12px",textAlign:"right",color:r.ot>0?"#2563eb":"var(--faint,#9ca3af)",whiteSpace:"nowrap" }}>{r.ot>0?"+"+formatKip(Math.round(r.ot)):"—"}{r.ot>0&&r.otHours>0?<div style={{ fontSize:10,color:"var(--faint,#9ca3af)" }}>{hoursText(r.otHours*60)}</div>:null}{r.hours>0?<div style={{ fontSize:10,color:"var(--faint,#9ca3af)" }}>{hoursText(r.hours*60)}</div>:null}</td>
                      <td style={{ padding:"10px 12px",textAlign:"right",fontWeight:700,whiteSpace:"nowrap" }}>{formatKip(r.amount)}</td>
                    </tr>
                  ))}
                  {monthRows.length===0&&<tr><td colSpan={6} style={{ padding:24,textAlign:"center",color:"var(--faint,#9ca3af)" }}>ຍັງບໍ່ມີພະນັກງານ / No active staff</td></tr>}
                </tbody>
                <tfoot><tr style={{ background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)" }}>
                  <td colSpan={5} style={{ padding:"12px",fontWeight:700 }}>ລວມຄ່າແຮງ / Total wages — {month}</td>
                  <td style={{ padding:"12px",textAlign:"right",fontWeight:700,fontSize:15,whiteSpace:"nowrap" }}>{formatKip(wageTotal)}</td>
                </tr></tfoot>
              </table>
            </div>
          </div>

          {/* Every logged day of the people paid by the clock, so the total can be checked */}
          {monthRows.filter(r=>shiftOf(r.p.id)).map(r=>{
            const days=r.ent.filter(e=>e.timeIn&&e.timeOut).sort((a,b)=>a.date.localeCompare(b.date)), hourly=r.p.payType==="hourly";
            const mins=days.reduce((m,e)=>m+shiftMins(e.timeIn,e.timeOut),0), td={ padding:"8px 12px",whiteSpace:"nowrap" };
            const money=(e)=>hourly?shiftPay(r.p,shiftOf(r.p.id),workDays,false,e.timeIn,e.timeOut).pay:Number(e.otAmount)||0;
            return (
              <div key={r.p.id} data-shiftmonth={r.p.id} style={{ ...card,padding:0,overflow:"hidden" }}>
                <div style={{ padding:"12px 14px",fontSize:13,fontWeight:700 }}>⏱️ ເວລາເຮັດວຽກ: {r.p.name} — {month}</div>
                {days.length===0?<div style={{ padding:"0 14px 14px",fontSize:13,color:"var(--faint,#9ca3af)" }}>ຍັງບໍ່ມີເວລາ, ບັນທຶກທີ່ແທັບ 📋 / No time logged yet, add it in the 📋 tab.</div>:(
                  <div style={{ overflowX:"auto" }}><table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
                    <thead><tr style={{ background:"var(--softer,#f9fafb)" }}>{["ວັນທີ","ເຂົ້າ–ອອກ","ຊົ່ວໂມງ",...(hourly?["ຄ່າແຮງ"]:["ໂອທີ","ເງິນເພີ່ມ"])].map((h,i)=><th key={h} style={{ ...td,textAlign:i>1?"right":"left" }}>{h}</th>)}</tr></thead>
                    <tbody>{days.map(e=>(
                      <tr key={e.id} style={{ borderTop:"1px solid var(--soft,#f3f4f6)" }}>
                        <td style={td}>{e.date.slice(8)}/{e.date.slice(5,7)}{e.status==="dayoff"?" 🏖️":""}</td><td style={td}>{e.timeIn}–{e.timeOut}</td>
                        <td style={{ ...td,textAlign:"right" }}>{hoursText(shiftMins(e.timeIn,e.timeOut))}</td>
                        {!hourly&&<td style={{ ...td,textAlign:"right" }}>{e.otHours?hoursText(e.otHours*60):"—"}</td>}
                        <td style={{ ...td,textAlign:"right" }}>{money(e)?formatKip(money(e)):"—"}</td>
                      </tr>))}
                      <tr style={{ borderTop:"2px solid var(--line,#e5e7eb)",fontWeight:700 }}><td style={td} colSpan={2}>ລວມ {days.length} ມື້</td><td style={{ ...td,textAlign:"right" }}>{hoursText(mins)}</td>{!hourly&&<td style={{ ...td,textAlign:"right" }}>{r.otHours?hoursText(r.otHours*60):"—"}</td>}<td style={{ ...td,textAlign:"right" }}>{formatKip(days.reduce((a,e)=>a+money(e),0))}</td></tr>
                    </tbody>
                  </table></div>
                )}
              </div>
            );
          })}

          {role==="owner" ? (
            <div style={card}>
              <div style={{ fontSize:13,fontWeight:700,marginBottom:6 }}>📒 ສົ່ງໄປບັນຊີ / Post to accounts</div>
              <div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:12,lineHeight:1.6 }}>
                ສ້າງລາຍຈ່າຍ 1 ແຖວ ໃນໝວດ 👥 ເງິນເດືອນ ສຳລັບເດືອນ {month}. ກົດຊ້ຳຈະອັບເດດແຖວເກົ່າ ບໍ່ເພີ່ມໃໝ່.<br/>
                Creates one expense row in 👥 ເງິນເດືອນ for {month}. Posting again updates that same row instead of adding a duplicate.
              </div>
              {posted && <div style={{ fontSize:12,color:"#166534",background:"#f0fdf4",border:"1px solid #bbf7d0",borderRadius:"calc(8px * var(--r,1))",padding:"8px 10px",marginBottom:10 }}>✓ ສົ່ງແລ້ວ / Posted: {formatKip(posted.amount)}{posted.amount!==wageTotal?` — ຕົວເລກປ່ຽນເປັນ ${formatKip(wageTotal)}, ກົດອີກຄັ້ງເພື່ອອັບເດດ / total changed, post again to update`:""}</div>}
              <button disabled={wageTotal<=0} onClick={()=>{ if(window.confirm(`ສົ່ງ ${formatKip(wageTotal)} ໄປບັນຊີເດືອນ ${month}?\n\nPost ${formatKip(wageTotal)} to ${month} expenses as staff wages?`)) onPostWages(month,wageTotal); }}
                style={{ width:"100%",padding:14,background:wageTotal>0?"var(--bar,#1a1a2e)":"var(--line,#e5e7eb)",color:wageTotal>0?"var(--gold,#f4d03f)":"var(--faint,#9ca3af)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:wageTotal>0?"pointer":"default",fontSize:14 }}>
                {posted?"🔄 ອັບເດດບັນຊີ / Update accounts":"📒 ສົ່ງໄປບັນຊີ / Post to accounts"}
              </button>
            </div>
          ) : (
            <div style={{ ...card,fontSize:12,color:"var(--mute,#6b7280)" }}>ສະເພາະເຈົ້າຂອງທີ່ສົ່ງເຂົ້າບັນຊີໄດ້ · Only the owner can post wages to the accounts.</div>
          )}
        </>
      )}
    </div>
  );
}

// ============================================================
// EXPENSES: helpers
// ------------------------------------------------------------
// Staff type the shop under one name and the goods under the other, and the same
// shop with and without "ຮ້ານ". Nothing already saved is rewritten: these only
// decide what is shown, searched, grouped and suggested.
// ============================================================
const EXP_LABELS = new Set([...EXPENSE_CATS.fixed,...EXPENSE_CATS.variable].map(c=>c.label));
// Where the money for an expense came from. Only "till" (entered in ກະ) touches a shift's cash;
// "bank" and "cash" are notes for the books. Older rows have none.
const PAID_FROM = [ { id:"bank", label:"🏦 ບັນຊີທະນາຄານ" }, { id:"cash", label:"💵 ເງິນສົດ" }, { id:"till", label:"💸 ຈ່າຍຈາກກະ" } ];
const catType = (id) => EXPENSE_CATS.fixed.some(c=>c.id===id) ? "fixed" : "variable";
/** What was bought. Cash taken from the till carries its category in the Lao field, so that one is skipped. */
const expTitle = (e) => { const lo=String(e.nameLao||"").trim(), en=String(e.name||"").trim(); return lo&&!EXP_LABELS.has(lo) ? lo : en||lo||"—"; };
/** One spelling for comparing Lao text: ຳ can be typed as one letter or as two. */
const plainText = (s) => String(s||"").normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
const shopKey = (s) => { const k=plainText(s).replace(/\s/g,""), r=k.replace(/^ຮ້ານ/,""); return !r||r==="ຄ້າ" ? k : r; };
const expItems = (e) => expTitle(e).split(/[,，]/).map(x=>x.trim()).filter(x=>x.length>1&&x.length<=28&&!x.startsWith("🧾"));
const WEEKDAYS = ["ວັນອາທິດ","ວັນຈັນ","ວັນອັງຄານ","ວັນພຸດ","ວັນພະຫັດ","ວັນສຸກ","ວັນເສົາ"];
const dayLabel = (d) => `${WEEKDAYS[new Date(d+"T00:00").getDay()]} ${d.split("-").reverse().join("/")}`;

/** Shops and goods used before, most used first. */
function expenseHistory(expenses) {
  const shops=new Map(), items=new Map();
  const add=(map,key,label,shop)=>{ let x=map.get(key); if(!x) map.set(key,x={ key,n:0,labels:{},shops:new Set() }); x.n++; x.labels[label]=(x.labels[label]||0)+1; if(shop) x.shops.add(shop); };
  expenses.forEach(e=>{
    if(e.deleted||e.type==="transfer") return;
    const shop=e.supplier&&e.paidFrom!=="till" ? shopKey(e.supplier) : "";   // a till row holds the cashier's name there
    if(shop) add(shops,shop,String(e.supplier).trim());
    expItems(e).forEach(i=>{ if(shopKey(i)!==shop) add(items,plainText(i),i,shop); });
  });
  const list=(m)=>[...m.values()].map(x=>({ ...x,label:Object.entries(x.labels).sort((a,b)=>b[1]-a[1]||b[0].length-a[0].length)[0][0] })).sort((a,b)=>b.n-a.n);
  return { shops:list(shops), items:list(items) };
}

/** Add a new expense, or change one (`edit`). `hidden`: amounts are locked, so the old one is not shown. */
function ExpenseForm({ edit, hidden, expenses, onSave, onCancel, onDelete, saved, onTyping }) {
  const today=localDay(new Date());
  const empty=()=>({ what:"",shop:"",category:"ingredients",amount:"",paid:"",date:today,month:today.slice(0,7) });
  const [f,setF]=useState(()=>edit ? { what:expTitle(edit),shop:edit.supplier||"",category:edit.category||"other_var",amount:hidden?"":String(Math.round(edit.amount)||""),paid:edit.paidFrom||"",date:edit.date||"",month:edit.month||"" } : empty());
  const [bad,setBad]=useState({});
  const [twin,setTwin]=useState(null);       // same day and amount already recorded
  const up=(p)=>{ setF(x=>({ ...x,...p })); setBad({}); setTwin(null); onTyping&&onTyping(); };
  const hist=expenseHistory(expenses);
  const till=!!edit&&edit.paidFrom==="till"; // part of a shift's cash count: its amount and day stay
  const amt=Number(f.amount)||0;

  const typedShop=shopKey(f.shop), knownShop=hist.shops.find(s=>s.key===typedShop);
  const shopHints=till||knownShop ? [] : hist.shops.filter(s=>!typedShop||s.key.includes(typedShop)||plainText(s.label).includes(plainText(f.shop))).slice(0,5);
  const parts=f.what.split(/[,，]/), piece=plainText(parts[parts.length-1]), had=parts.slice(0,-1).map(plainText);
  const itemHints=hist.items.some(i=>i.key===piece)||(!piece&&!typedShop) ? [] : hist.items.filter(i=>!had.includes(i.key)&&(!piece||i.key.includes(piece))&&(piece||i.shops.has(typedShop)))
    .sort((a,b)=>(b.shops.has(typedShop)?1:0)-(a.shops.has(typedShop)?1:0)||b.n-a.n).slice(0,6);

  const save=()=>{
    const b={}; if(!f.what.trim()) b.what=1; if(!amt&&!(edit&&hidden)) b.amount=1; if(!edit&&!f.paid) b.paid=1; if(!f.date&&!f.month) b.date=1;
    setBad(b); if(Object.keys(b).length) return;
    const amount=till||(edit&&hidden&&!amt) ? edit.amount : amt, date=f.date||null, moved=!edit||edit.amount!==amount||edit.date!==date;
    const same=moved&&date&&expenses.find(x=>!x.deleted&&x.type!=="transfer"&&x.id!==edit?.id&&x.date===date&&x.amount===amount);
    if(same&&!twin){ setTwin(same); return; }
    const what=f.what.trim(), base={ type:catType(f.category),category:f.category,amount,date,month:f.month||f.date.slice(0,7),supplier:(till?edit.supplier:knownShop&&(!edit||shopKey(edit.supplier)!==typedShop)?knownShop.label:f.shop.trim())||null };
    if(edit){
      const row={ ...edit,...base,...(till?{}:{ paidFrom:f.paid||null }) }, lo=String(edit.nameLao||"").trim();
      if(what!==expTitle(edit)) row[lo&&!EXP_LABELS.has(lo)?"nameLao":"name"]=what;
      onSave(row);
    } else {
      onSave({ id:genId(),name:what,nameLao:what,...base,paidFrom:f.paid,deleted:false,createdAt:new Date().toISOString() });
      setF(x=>({ ...empty(),category:x.category,date:x.date,month:x.month }));  // the next bill is usually the same day
    }
    setTwin(null);
  };

  const inp=(k)=>({ width:"100%",minHeight:46,padding:"8px 12px",borderRadius:"calc(8px * var(--r,1))",border:bad[k]?"2px solid var(--bad,#dc2626)":"1px solid var(--line2,#d1d5db)",fontSize:16,boxSizing:"border-box",background:"var(--card,#fff)",color:"var(--ink,#1a1a2e)",fontFamily:"inherit" });
  const lab={ display:"block",fontSize:13,fontWeight:600,color:"var(--ink2,#374151)",marginBottom:4 };
  const note=(t)=><div role="alert" style={{ fontSize:13,fontWeight:600,color:"var(--bad,#dc2626)",marginTop:4 }}>{t}</div>;
  const warn=(t)=><div style={{ fontSize:13,color:"#92400e",background:"#fef3c7",borderRadius:"calc(8px * var(--r,1))",padding:"6px 10px",marginTop:6,lineHeight:1.5 }}>{t}</div>;
  const hints=(list,pick)=>list.length>0&&<div style={{ display:"flex",flexWrap:"wrap",gap:6,marginTop:6 }}>{list.map(h=><button key={h.key} type="button" onClick={()=>pick(h.label)} style={{ minHeight:36,padding:"4px 12px",borderRadius:"calc(18px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--soft,#f3f4f6)",color:"var(--ink2,#374151)",fontSize:13,cursor:"pointer",fontFamily:"inherit",maxWidth:"100%",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{h.label}</button>)}</div>;

  return (
    <form data-exp={edit?"edit":"add"} onSubmit={e=>{ e.preventDefault(); save(); }} style={{ display:"flex",flexDirection:"column",gap:12 }}>
      {saved&&<div role="status" style={{ fontSize:14,fontWeight:600,lineHeight:1.5,color:"#166534",background:"#dcfce7",border:"1px solid #86efac",borderRadius:"calc(8px * var(--r,1))",padding:"8px 12px",overflowWrap:"anywhere" }}>✅ ບັນທຶກແລ້ວ: {saved}</div>}
      {!till&&<div>
        <label style={lab}>🏪 ຮ້ານ / Shop
          <input value={f.shop} onChange={e=>up({ shop:e.target.value })} placeholder="ຊື້ຢູ່ໃສ" autoComplete="off" style={{ ...inp("shop"),marginTop:4,fontWeight:400 }} />
        </label>
        {hints(shopHints,(t)=>up({ shop:t }))}
      </div>}
      <div>
        <label style={lab}>ຊື້ຫຍັງ / Items
          <input value={f.what} onChange={e=>up({ what:e.target.value })} placeholder="ເຊັ່ນ ໄຂ່, ແປ້ງ, ເນີຍ" autoComplete="off" style={{ ...inp("what"),marginTop:4,fontWeight:400 }} />
        </label>
        {bad.what&&note("ໃສ່ຊື່ເຄື່ອງທີ່ຊື້ກ່ອນ")}
        {hints(itemHints,(t)=>up({ what:[...parts.slice(0,-1).map(x=>x.trim()),t].join(", ") }))}
      </div>
      <label style={lab}>ໝວດ / Category
        <select value={f.category} onChange={e=>up({ category:e.target.value })} style={{ ...inp("category"),marginTop:4,fontWeight:400 }}>
          <optgroup label="ແປຜັນ / Variable">{EXPENSE_CATS.variable.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</optgroup>
          <optgroup label="ຄົງທີ່ / Fixed">{EXPENSE_CATS.fixed.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</optgroup>
        </select>
      </label>
      <div>
        <label style={lab}>ຈຳນວນເງິນ / Amount (₭)
          <input value={amt?amt.toLocaleString("en-US"):f.amount} onChange={e=>up({ amount:e.target.value.normalize("NFKC").replace(/\D/g,"").slice(0,11) })} disabled={till} inputMode="numeric" autoComplete="off" placeholder={edit&&hidden?"ບໍ່ປ່ຽນ / unchanged":"0"} style={{ ...inp("amount"),marginTop:4,fontSize:22,fontWeight:700,textAlign:"right",opacity:till?0.6:1 }} />
        </label>
        {bad.amount&&note("ໃສ່ຈຳນວນເງິນກ່ອນ")}
        {till&&warn("ຈ່າຍຈາກເງິນສົດໃນກະ: ປ່ຽນຈຳນວນ ແລະ ວັນທີບໍ່ໄດ້ ເພາະຈະເຮັດໃຫ້ຍອດເງິນສົດຂອງກະຜິດ")}
        {!till&&amt>0&&amt<1000&&warn("⚠️ ຕ່ຳກວ່າ 1,000 ₭ — ລືມໃສ່ສູນບໍ?")}
      </div>
      {!till&&<div role="group" aria-label="paid from">
        <div style={lab}>ຈ່າຍຈາກ / Paid from</div>
        <div style={{ display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8 }}>
          {PAID_FROM.slice(0,2).map(p=>{ const on=f.paid===p.id; return <button key={p.id} type="button" aria-pressed={on} onClick={()=>up({ paid:p.id })} style={{ minHeight:48,padding:"6px 8px",borderRadius:"calc(8px * var(--r,1))",border:on?"2px solid var(--bar,#1a1a2e)":bad.paid?"2px solid var(--bad,#dc2626)":"1px solid var(--line2,#d1d5db)",background:on?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:on?"var(--gold,#f4d03f)":"var(--ink2,#374151)",fontWeight:on?700:500,fontSize:15,cursor:"pointer",fontFamily:"inherit" }}>{p.label}</button>; })}
        </div>
        {bad.paid&&note("ເລືອກກ່ອນວ່າຈ່າຍຈາກໃສ")}
        {f.paid==="cash"&&warn("ຖ້າເອົາເງິນຈາກລິ້ນຊັກຂອງກະ ໃຫ້ບັນທຶກຢູ່ໜ້າ ກະ → ຈ່າຍອອກ ແທນ. ຢ່າບັນທຶກສອງບ່ອນ")}
      </div>}
      {!till&&<div>
        <div style={{ display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8 }}>
          <label style={lab}>📅 ວັນທີ / Date<input type="date" value={f.date} onChange={e=>up({ date:e.target.value,month:(e.target.value||"").slice(0,7)||f.month })} style={{ ...inp("date"),marginTop:4,fontWeight:400 }} /></label>
          <label style={lab}>ເດືອນບັນຊີ / Month<input type="month" value={f.month} onChange={e=>up({ month:e.target.value })} style={{ ...inp("date"),marginTop:4,fontWeight:400 }} /></label>
        </div>
        {bad.date&&note("ເລືອກວັນທີກ່ອນ")}
        {f.date&&<div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginTop:4 }}>{dayLabel(f.date)}{f.date===today?" (ມື້ນີ້)":""}</div>}
        {f.date>today&&warn("⚠️ ວັນທີນີ້ຍັງບໍ່ທັນຮອດ")}
      </div>}
      {twin&&warn(<>⚠️ ມີແລ້ວ: <b>{expTitle(twin)}{twin.supplier?` · ${twin.supplier}`:""}</b> ມື້ດຽວກັນ ແລະ ຈຳນວນເງິນເທົ່າກັນ. ຖ້າເປັນຄົນລະບິນ ໃຫ້ກົດບັນທຶກອີກຄັ້ງ</>)}
      <div style={{ display:"flex",gap:8 }}>
        {edit&&<button type="button" onClick={onDelete} style={{ minHeight:48,padding:"0 16px",background:"#fee2e2",color:"#b91c1c",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:15,cursor:"pointer",fontFamily:"inherit" }}>🗑️ ລຶບ</button>}
        {edit&&<button type="button" onClick={onCancel} style={{ flex:1,minHeight:48,background:"var(--soft,#f3f4f6)",color:"var(--ink2,#374151)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:600,fontSize:15,cursor:"pointer",fontFamily:"inherit" }}>ຍົກເລີກ</button>}
        <button type="submit" style={{ flex:2,minHeight:48,background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:16,cursor:"pointer",fontFamily:"inherit" }}>{twin?"ບັນທຶກອີກບິນ":"ບັນທຶກ"}</button>
      </div>
    </form>
  );
}

// ============================================================
// ACCOUNTING (with addons in revenue)
// ============================================================
function AccountingView({ phone, sales, expenses, masked, onToggleNumbers, onAddExpense, onEditExpense, onDeleteExpense }) {
  const K = (v) => maskKip(masked, v);
  const [sel,setSel]=useState(()=>localDay(new Date()).slice(0,7));
  const [tab,setTab]=useState(()=>stor.get("acctTab","list"));
  const [find,setFind]=useState(""), [fCat,setFCat]=useState(""), [fShop,setFShop]=useState(""), [fPaid,setFPaid]=useState(""), [bySize,setBySize]=useState(false);
  const [adding,setAdding]=useState(false), [editing,setEditing]=useState(null), [saved,setSaved]=useState(null);
  const side=useWindowSize().width>=1000&&!phone;   // room for the form beside the list
  const allCats=[...EXPENSE_CATS.fixed,...EXPENSE_CATS.variable];
  const show=(t)=>{ setTab(t); stor.set("acctTab",t); };
  const line=(e,amount=true)=>`${expTitle(e)}${amount?` · ${formatKip(e.amount)}`:""}${e.date?` · ${fmtDate(e.date)}`:""}`;
  const addNew=(e)=>{ onAddExpense(e); setSel(e.month); setSaved({ id:e.id,add:true,text:line(e) }); };
  const saveEdit=(e)=>{ onEditExpense(e); setEditing(null); setSaved({ id:e.id,text:`ແກ້ແລ້ວ: ${line(e,!masked)}` }); };
  const remove=()=>{ if(!window.confirm(`ລຶບລາຍຈ່າຍນີ້? / Delete this expense?\n\n${line(editing,!masked)}`))return; onDeleteExpense(editing.id); setSaved({ text:`ລຶບແລ້ວ: ${line(editing,!masked)}` }); setEditing(null); };

  const orderNet = (o) => o.items.reduce((s,i)=>s+itemPrice(i)*i.qty,0) - (o.discount||0);
  const monthSales=sales.filter(s=>!s.voided&&s.payment!=="foc"&&localDay(s.date).startsWith(sel));
  const revenue=monthSales.reduce((s,o)=>s+orderNet(o),0);
  // Deleted expenses are kept as hidden tombstones so the delete propagates to
  // other devices instead of the row reappearing on the next sync.
  // Cash drops move money between the till and the bank; they are logged as
  // expense rows so they sync, but they are not spending and must not reach the
  // P&L, the category breakdown or the expense list.
  const monthExp=expenses.filter(e=>e.month===sel&&!e.deleted&&e.type!=="transfer")
    .sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
  const cogs=monthExp.filter(e=>COGS_IDS.includes(e.category)).reduce((s,e)=>s+e.amount,0);
  const grossProfit=revenue-cogs;
  const fixedTotal=monthExp.filter(e=>e.type==="fixed").reduce((s,e)=>s+e.amount,0);
  const varNonCogs=monthExp.filter(e=>e.type==="variable"&&!COGS_IDS.includes(e.category)).reduce((s,e)=>s+e.amount,0);
  // Commission the delivery apps kept. It is a real selling cost, but it never
  // passes through the expense sheet — it is deducted from the payout — so it is
  // computed from the bills rather than keyed in by hand.
  const dlCommission=monthSales.filter(o=>payInfo(o.payment).fee).reduce((s,o)=>s+orderFee(o),0);
  const netIncome=grossProfit-fixedTotal-varNonCogs-dlCommission;
  const gm=revenue>0?(grossProfit/revenue*100):0;
  const nm=revenue>0?(netIncome/revenue*100):0;
  const byCat={};
  monthExp.forEach(e=>{const c=allCats.find(x=>x.id===e.category);const key=c?.id||"other";if(!byCat[key])byCat[key]={...c,items:[],total:0,type:e.type};byCat[key].items.push(e);byCat[key].total+=e.amount;});
  const sortedCats=Object.values(byCat).sort((a,b)=>b.total-a.total);
  const totalExpAll=sortedCats.reduce((s,c)=>s+c.total,0);
  // ── Expense list: one day after another, with what was spent that day ──
  const shopsHere=expenseHistory(monthExp).shops;
  const paidHere=[...PAID_FROM,{ id:"none",label:"ຍັງບໍ່ລະບຸ" }].map(p=>({ ...p,n:monthExp.filter(e=>(e.paidFrom||"none")===p.id).length })).filter(p=>p.n||p.id===fPaid);
  const q=plainText(find), digits=find.replace(/[,.\s₭]/g,""), byNumber=/^\d{3,}$/.test(digits);
  const shown=monthExp.filter(e=>{
    if(fCat&&e.category!==fCat) return false;
    if(fShop&&(e.paidFrom==="till"||shopKey(e.supplier)!==fShop)) return false;
    if(fPaid&&(e.paidFrom||"none")!==fPaid) return false;
    if(!q) return true;
    return plainText([e.name,e.nameLao,e.supplier,allCats.find(c=>c.id===e.category)?.label,e.date&&fmtDate(e.date)].filter(Boolean).join(" ")).includes(q)||(byNumber&&!masked&&String(Math.round(e.amount)).includes(digits));
  });
  const shownTotal=shown.reduce((s,e)=>s+e.amount,0), filtering=!!(q||fCat||fShop||fPaid), big=bySize&&!masked;
  const groups=[]; (big?[...shown].sort((a,b)=>b.amount-a.amount):shown).forEach(e=>{ const k=big?"size":e.date||""; let g=groups.find(x=>x.k===k); if(!g) groups.push(g={ k,rows:[],sum:0 }); g.rows.push(e); g.sum+=e.amount; });
  const clearFind=()=>{ setFind(""); setFCat(""); setFShop(""); setFPaid(""); };
  const cardBox={ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:16,border:"1px solid var(--line,#e5e7eb)",boxSizing:"border-box",minWidth:0 };
  const pickBox=(on)=>({ flex:"1 1 130px",minWidth:0,minHeight:44,padding:"6px 10px",borderRadius:"calc(8px * var(--r,1))",border:on?"2px solid var(--bar,#1a1a2e)":"1px solid var(--line2,#d1d5db)",background:"var(--card,#fff)",color:"var(--ink2,#374151)",fontSize:14,fontWeight:on?700:500,fontFamily:"inherit" });
  const addBox=(
    <div style={{ ...cardBox,...(side?{ position:"sticky",top:16 }:{ marginBottom:14 }) }}>
      {side ? <div style={{ fontSize:16,fontWeight:700,marginBottom:12 }}>➕ ເພີ່ມລາຍຈ່າຍ</div>
        : <button onClick={()=>setAdding(a=>!a)} aria-expanded={adding} style={{ width:"100%",minHeight:48,border:"none",borderRadius:"calc(10px * var(--r,1))",background:adding?"var(--soft,#f3f4f6)":"var(--bar,#1a1a2e)",color:adding?"var(--ink2,#374151)":"var(--gold,#f4d03f)",fontWeight:700,fontSize:16,cursor:"pointer",fontFamily:"inherit",marginBottom:adding?14:0 }}>{adding?"✕ ປິດ":"➕ ເພີ່ມລາຍຈ່າຍ"}</button>}
      {(side||adding)&&<ExpenseForm expenses={expenses} saved={saved?.add?saved.text:null} onTyping={()=>setSaved(null)} onSave={addNew} />}
    </div>
  );
  const listBox=(
    <div data-exp="list" style={cardBox}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"baseline",gap:10,flexWrap:"wrap",marginBottom:10 }}>
        <div style={{ fontSize:16,fontWeight:700 }}>📋 ລາຍຈ່າຍທັງໝົດ</div>
        <div data-exp="total" style={{ fontSize:15,color:"var(--ink2,#374151)" }}>{shown.length}{filtering?` / ${monthExp.length}`:""} ລາຍການ · <b style={{ fontSize:18,color:"var(--bad,#dc2626)" }}>{K(shownTotal)}</b></div>
      </div>
      <input type="search" aria-label="search" value={find} onChange={e=>setFind(e.target.value)} placeholder="🔍 ຄົ້ນຫາ ເຄື່ອງ, ຮ້ານ ຫຼື ຈຳນວນເງິນ" style={{ width:"100%",minHeight:46,padding:"8px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",background:"var(--card,#fff)",color:"var(--ink,#1a1a2e)",fontSize:16,boxSizing:"border-box",fontFamily:"inherit",marginBottom:8 }} />
      <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:6 }}>
        <select aria-label="category" value={fCat} onChange={e=>setFCat(e.target.value)} style={pickBox(fCat)}><option value="">ທຸກໝວດ</option>{sortedCats.map(c=><option key={c.id} value={c.id}>{c.label} ({c.items.length})</option>)}</select>
        <select aria-label="shop" value={fShop} onChange={e=>setFShop(e.target.value)} style={pickBox(fShop)}><option value="">ທຸກຮ້ານ</option>{shopsHere.map(s=><option key={s.key} value={s.key}>{s.label} ({s.n})</option>)}</select>
        <select aria-label="paid from" value={fPaid} onChange={e=>setFPaid(e.target.value)} style={pickBox(fPaid)}><option value="">ຈ່າຍຈາກ: ທັງໝົດ</option>{paidHere.map(p=><option key={p.id} value={p.id}>{p.label} ({p.n})</option>)}</select>
        {!masked&&<select aria-label="order" value={bySize?"size":"day"} onChange={e=>setBySize(e.target.value==="size")} style={pickBox(bySize)}><option value="day">ລຽງຕາມວັນ</option><option value="size">ຈ່າຍຫຼາຍກ່ອນ</option></select>}
        {filtering&&<button onClick={clearFind} style={{ minHeight:44,padding:"0 14px",borderRadius:"calc(8px * var(--r,1))",border:"none",background:"var(--soft,#f3f4f6)",color:"var(--ink2,#374151)",fontWeight:600,fontSize:14,cursor:"pointer",fontFamily:"inherit" }}>✕ ເບິ່ງທັງໝົດ</button>}
      </div>
      {saved&&!saved.add&&<div role="status" style={{ fontSize:14,fontWeight:600,color:"#166534",background:"#dcfce7",border:"1px solid #86efac",borderRadius:"calc(8px * var(--r,1))",padding:"8px 12px",margin:"6px 0",overflowWrap:"anywhere" }}>{`✅ ${saved.text}`}</div>}
      {shown.length===0&&<div style={{ color:"var(--mute,#6b7280)",textAlign:"center",padding:"28px 12px",fontSize:14 }}>{filtering?"ບໍ່ພົບລາຍຈ່າຍທີ່ຄົ້ນຫາ":"ເດືອນນີ້ຍັງບໍ່ມີລາຍຈ່າຍ"}</div>}
      {groups.map(g=>(
        <div key={g.k||"none"} data-day={g.k}>
          {!big&&<div style={{ display:"flex",justifyContent:"space-between",gap:10,background:"var(--soft,#f3f4f6)",borderRadius:"calc(6px * var(--r,1))",padding:"7px 10px",marginTop:12,fontSize:14,fontWeight:700,color:"var(--ink2,#374151)" }}>
            <span>{g.k?dayLabel(g.k):"ລາຍເດືອນ (ບໍ່ມີວັນທີ)"} <span style={{ fontWeight:500,color:"var(--mute,#6b7280)" }}>· {g.rows.length} ລາຍການ</span></span><span style={{ whiteSpace:"nowrap" }}>{K(g.sum)}</span>
          </div>}
          {g.rows.map(e=>{
            const title=expTitle(e), en=String(e.name||"").trim(), shop=String(e.supplier||"").trim(), sub=[en!==title&&!EXP_LABELS.has(en)&&plainText(en)!==plainText(shop)?en:"",shop&&plainText(shop)!==plainText(title)?shop:""].filter(Boolean);
            return (
              <div key={e.id} data-row={e.id} style={{ display:"flex",alignItems:"center",gap:10,padding:"8px 4px 8px 10px",borderBottom:"1px solid var(--soft,#f3f4f6)",background:saved?.id===e.id?"#f0fdf4":"transparent" }}>
                <div style={{ flex:1,minWidth:0,overflowWrap:"anywhere" }}>
                  <div style={{ fontSize:15,fontWeight:600,lineHeight:1.45 }}>{title}</div>
                  <div style={{ fontSize:13,color:"var(--mute,#6b7280)",lineHeight:1.5 }}>{big&&e.date?`${fmtDate(e.date)} · `:""}{allCats.find(c=>c.id===e.category)?.label||"—"}{sub.length?` · ${sub.join(" · ")}`:""}{e.paidFrom?` · ${PAID_FROM.find(p=>p.id===e.paidFrom)?.label||""}`:""}</div>
                </div>
                <div style={{ fontSize:16,fontWeight:700,whiteSpace:"nowrap",color:"var(--ink,#1a1a2e)" }}>{K(e.amount)}</div>
                <button onClick={()=>{ setSaved(null); setEditing(e); }} aria-label={`ແກ້ ${title}`} style={{ width:44,height:44,flexShrink:0,border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(8px * var(--r,1))",background:"var(--card,#fff)",color:"var(--ink2,#374151)",fontSize:16,cursor:"pointer",padding:0 }}>✏️</button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );

  const tabs=(
    <div style={{ display:"flex",gap:4,marginBottom:side?0:16,background:"var(--card,#fff)",padding:4,borderRadius:"calc(10px * var(--r,1))",width:phone?"auto":"fit-content" }}>
        {[["list","📋 ລາຍຈ່າຍ"],["sum","📊 ສະຫຼຸບກຳໄລ"]].map(([k,l])=><button key={k} onClick={()=>show(k)} style={{ flex:1,minHeight:44,padding:"8px 18px",borderRadius:"calc(8px * var(--r,1))",border:"none",cursor:"pointer",whiteSpace:"nowrap",background:tab===k?"var(--bar,#1a1a2e)":"transparent",color:tab===k?"var(--gold,#f4d03f)":"var(--ink2,#374151)",fontWeight:tab===k?700:500,fontSize:15,fontFamily:"inherit" }}>{l}</button>)}
      </div>
  );

  return (
    <div style={{ padding:phone?"14px 12px":"20px 24px",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",background:"var(--page,#f0ece4)",minHeight:"100vh" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20 }}>
        <div><h1 style={{ margin:0,fontSize:22,fontWeight:700 }}>📒 ບັນຊີ</h1><div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>Income Statement</div></div>{side&&tabs}
        <div style={{ display:"flex",gap:8,alignItems:"center",flexWrap:"wrap" }}>
          <EyeToggle masked={masked} onToggle={onToggleNumbers} />
          <input type="month" value={sel} onChange={e=>setSel(e.target.value)} style={{ padding:"8px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:14 }} />
        </div>
      </div>
      {!side&&tabs}
      {/* Kept in place while the summary is open, so a half-typed bill is not lost. */}
      <div style={{ display:tab==="sum"?"none":side?"grid":"block",gridTemplateColumns:"360px minmax(0,1fr)",gap:16,alignItems:"start" }}>{addBox}{listBox}</div>
      {editing&&<div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.6)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:12 }}>
        <div role="dialog" aria-label="ແກ້ລາຍຈ່າຍ" style={{ ...cardBox,padding:20,width:"100%",maxWidth:460,maxHeight:"100%",overflowY:"auto" }}>
          <div style={{ fontSize:17,fontWeight:700,marginBottom:12 }}>✏️ ແກ້ລາຍຈ່າຍ</div>
          <ExpenseForm key={editing.id} edit={editing} hidden={masked} expenses={expenses} onSave={saveEdit} onCancel={()=>setEditing(null)} onDelete={remove} />
        </div>
      </div>}
      {tab==="sum"&&<>
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:20,border:"1px solid var(--line,#e5e7eb)",marginBottom:16 }}>
        <div style={{ fontSize:15,fontWeight:700,marginBottom:14 }}>📊 ລາຍງານ {sel}</div>
        {[
          {label:"💰 ລາຍຮັບ (Revenue)",val:revenue,color:"var(--ok,#16a34a)",extra:`${monthSales.length} ໃບ`},
          {label:"− COGS (ວັດຖຸດິບ + ບັນຈຸພັນ)",val:cogs,color:"var(--bad,#dc2626)",indent:16},
          {label:"= ກຳໄລຂັ້ນຕົ້ນ",val:grossProfit,color:"var(--cyan,#0891b2)",bold:true,extra:`${gm.toFixed(1)}%`,sep:true},
          {label:"− ຄ່າໃຊ້ຈ່າຍຄົງທີ່",val:fixedTotal,color:"var(--bad,#dc2626)",indent:16},
          {label:"− ຄ່າໃຊ້ຈ່າຍແປຜັນອື່ນ",val:varNonCogs,color:"var(--bad,#dc2626)",indent:16},
          ...(dlCommission>0?[{label:"− ຄ່າຄອມແອັບສົ່ງ",val:dlCommission,color:"var(--bad,#dc2626)",indent:16}]:[]),
          {label:"= ກຳໄລສຸດທິ",val:netIncome,color:netIncome>=0?"var(--price,#7c3aed)":"var(--bad,#dc2626)",big:true,extra:`${nm.toFixed(1)}%`,sep2:true},
        ].map((r,i)=>(
          <div key={i} style={{ display:"flex",justifyContent:"space-between",padding:r.big?"14px 0":"7px 0",borderTop:r.big?"2px solid var(--bar,#1a1a2e)":r.sep||r.sep2?"1px solid var(--line2,#d1d5db)":"1px solid var(--soft,#f3f4f6)",paddingLeft:r.indent||0 }}>
            <span style={{ fontSize:r.big?15:13,fontWeight:r.big||r.bold?700:500 }}>{r.label}</span>
            <span style={{ display:"flex",gap:8,alignItems:"center" }}>
              {r.extra&&<span style={{ fontSize:11,color:"var(--mute,#6b7280)",background:"var(--soft,#f3f4f6)",padding:"2px 6px",borderRadius:4 }}>{r.extra}</span>}
              <span style={{ fontSize:r.big?18:14,fontWeight:700,color:r.color }}>{K(r.val)}</span>
            </span>
          </div>
        ))}
      </div>
        <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:16,border:"1px solid var(--line,#e5e7eb)" }}>
          <div style={{ fontSize:14,fontWeight:600,marginBottom:14 }}>📊 ໝວດໝູ່</div>
          {sortedCats.length===0?<div style={{ color:"var(--faint,#9ca3af)",textAlign:"center",padding:20,fontSize:13 }}>ຍັງບໍ່ມີ</div>:
            <div>
              {sortedCats.map(c=>{
                const pct=totalExpAll>0?(c.total/totalExpAll*100):0;
                const isCogs=COGS_IDS.includes(c.id);
                return(
                  <button key={c.id} onClick={()=>{ clearFind(); setFCat(c.id); show("list"); }} style={{ display:"block",width:"100%",textAlign:"left",background:"none",border:"none",padding:"6px 0",marginBottom:6,cursor:"pointer",fontFamily:"inherit",color:"inherit" }}>
                    <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3 }}>
                      <span style={{ fontSize:14,fontWeight:600 }}>{c.label}{isCogs&&<span style={{ marginLeft:4,fontSize:9,background:"#fef3c7",color:"var(--amber,#d97706)",padding:"1px 4px",borderRadius:3 }}>COGS</span>}</span>
                      <span style={{ fontSize:14,fontWeight:700,color:"var(--bad,#dc2626)" }}>{K(c.total)}</span>
                    </div>
                    <div style={{ height:5,background:"var(--soft,#f3f4f6)",borderRadius:"calc(3px * var(--r,1))",overflow:"hidden",marginBottom:3 }}>
                      <div style={{ height:"100%",width:`${pct}%`,background:c.type==="fixed"?"var(--price,#7c3aed)":isCogs?"var(--amber,#d97706)":"var(--warn,#ea580c)" }} />
                    </div>
                    <div style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>{pct.toFixed(1)}% · {c.items.length} ລາຍການ ›</div>
                  </button>
                );
              })}
            </div>
          }
        </div>
      </>}
    </div>
  );
}

// ============================================================
// SALES HISTORY
// ============================================================
function SalesHistoryView({ sales, setSales, shopInfo, role, byWho = "" }) {
  // Cashiers can reprint and cancel today's bills; older ones and totals need a manager.
  const todayOnly = role==="cashier", today = new Date().toDateString();
  const pool = todayOnly ? sales.filter(s=>new Date(s.date).toDateString()===today) : sales;
  const [search,setSearch]=useState("");
  const [dateFrom,setDateFrom]=useState("");
  const [dateTo,setDateTo]=useState("");
  const [statusFilter,setStatusFilter]=useState("all");
  const [excludeVoid,setExcludeVoid]=useState(false);
  const [excludeFoc,setExcludeFoc]=useState(false);
  const [sortDir,setSortDir]=useState("desc"); // desc = newest first, asc = oldest first
  const [voidTarget,setVoidTarget]=useState(null);
  // Upload status: ids in "pendingSales" failed to reach the cloud (offline). Poll
  // localStorage (free — no DB query) so the per-row dots update as they upload.
  const [pendingIds,setPendingIds]=useState(()=>stor.get("pendingSales",[]));
  useEffect(()=>{ const id=setInterval(()=>setPendingIds(stor.get("pendingSales",[])),3000); return ()=>clearInterval(id); },[]);
  const pendingSet=new Set(pendingIds);
  const markPending=(id,ok)=>{ const p=stor.get("pendingSales",[]); const n=ok?p.filter(x=>x!==id):(p.includes(id)?p:[...p,id]); stor.set("pendingSales",n); setPendingIds(n); };
  const voidOrder=(order,reason,print)=>{
    const voidedOrder={...order,voided:true,voidReason:reason+byWho,voidedAt:new Date().toISOString()};
    const updated=sales.map(s=>s.id===order.id?voidedOrder:s);
    setSales(updated); stor.set("sales",updated); setVoidTarget(null);
    if(print) setTimeout(()=>printReceipt(voidedOrder,shopInfo),150);
    syncOrder(voidedOrder).then(ok=>markPending(order.id,ok)).catch(()=>markPending(order.id,false));
  };
  // Owner-only: permanently remove a VOIDED bill (e.g. test transactions). Marked
  // deleted + synced (kept as a hidden tombstone) so it disappears on every device.
  const deleteBill=(order)=>{
    if(!order.voided){alert("ຕ້ອງ ຍົກເລີກ ກ່ອນ ຈຶ່ງລຶບໄດ້ / Void the bill first, then it can be removed.");return;}
    if(!window.confirm(`ລຶບໃບບິນ #${order.id.toUpperCase()} ຖາວອນ?\nຈະຫາຍໄປຈາກທຸກເຄື່ອງ (ສະເພາະໃບຍົກເລີກ).\nPermanently remove this VOID bill from all devices?`))return;
    const del={...order,deleted:true};
    const updated=sales.map(s=>s.id===order.id?del:s); // keep as tombstone (filtered from all views)
    setSales(updated); stor.set("sales",updated);
    syncOrder(del).then(ok=>markPending(order.id,ok)).catch(()=>markPending(order.id,false));
  };

  const passStatus=(s)=>{
    if(statusFilter==="all")return true;
    if(statusFilter==="void")return s.voided;
    return s.payment===statusFilter; // cash / qr / transfer / foc
  };

  // Reliable newest-first order (sorted by date/time — the merge/Map order isn't
  // guaranteed chronological once bills arrive from multiple devices).
  const filteredAll=pool.filter(s=>{
    if(s.deleted)return false; // removed bills are hidden everywhere
    // Text search: bill ID, item name (EN/Lao), or the customer remark (note)
    const q=search.trim().toLowerCase();
    const matchesSearch=q===""
      ||s.id.toLowerCase().includes(q)
      ||(s.note||"").toLowerCase().includes(q)
      ||s.items.some(i=>i.name.toLowerCase().includes(q)||(i.nameLao||"").includes(search.trim())||(i.custom&&"ສັ່ງພິເສດ custom".includes(q)));
    if(!matchesSearch)return false;
    if(!passStatus(s))return false;
    if(excludeVoid&&s.voided)return false;       // optionally leave voids out of the list/report
    if(excludeFoc&&s.payment==="foc")return false; // and FOC/free bills

    // Date range filter
    if(dateFrom||dateTo){
      const sDate=localDay(s.date);
      if(dateFrom&&sDate<dateFrom)return false;
      if(dateTo&&sDate>dateTo)return false;
    }
    return true;
  }).sort((a,b)=> sortDir==="asc" ? new Date(a.date)-new Date(b.date) : new Date(b.date)-new Date(a.date));
  const filtered=filteredAll.slice(0,150); // cap the on-screen list; print uses the full set

  const STATUS_CHIPS=[["all","ທັງໝົດ"],...PAYMENTS.map(m=>[m.id,`${m.icon} ${m.lao}`]),["void","🚫 ຍົກເລີກ"]];

  // Force a full re-sync now: pull the complete cloud set (reset cursor) and re-push
  // anything still waiting to upload. (Data is ALWAYS saved locally the instant a
  // sale is rung up — this button just hurries the cloud sync along.)
  const [syncMsg,setSyncMsg]=useState("");
  const syncNow=()=>{
    stor.set("salesCursor","1970-01-01T00:00:00.000Z");
    stor.set("shiftsCursor","1970-01-01T00:00:00.000Z");
    const cur=stor.get("sales",[]);
    stor.get("pendingSales",[]).forEach(id=>{ const o=cur.find(x=>x.id===id); if(o) syncOrder(o).then(ok=>markPending(id,ok)); });
    setSyncMsg("🔄 ກຳລັງ sync... ຈະອັບເດດພາຍໃນ ~30 ວິ / Syncing — updates within ~30s");
    setTimeout(()=>setSyncMsg(""),6000);
  };

  // Print the CURRENTLY FILTERED history (respects search / status / date range) as
  // a table incl. customer remark and items.
  const printHistory=()=>{
    const esc=(s)=>String(s==null?"":s).replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
    const label = (dateFrom||dateTo)
      ? `${dateFrom||"..."} → ${dateTo||"..."}`
      : (statusFilter!=="all"? (STATUS_CHIPS.find(c=>c[0]===statusFilter)?.[1]||statusFilter) : "ທັງໝົດ / All");
    const net=(s)=>s.items.reduce((a,it)=>a+itemPrice(it)*it.qty,0)-(s.discount||0);
    const rows=filteredAll.map(s=>{          // in the same order as on screen (sort toggle)
      const items=s.items.map(it=>`${esc(it.name)}×${it.qty}`).join(", ");
      const pay=payInfo(s.payment).lao+(s.bank?` ${s.bank}`:"");
      return `<tr${s.voided?' style="color:#b91c1c"':''}><td>${fmtDT(s.date)}</td><td>#${esc(s.id.toUpperCase())}${s.voided?" (VOID)":""}</td><td>${esc(s.cashier||"—")}</td><td>${items}</td><td>${esc((s.note||"").replace(/\n/g," / "))}</td><td>${pay}</td><td class="num">${s.voided?"—":formatKip(net(s))}</td></tr>`;
    }).join("");
    // Categorise by payment type
    const nonVoid=filteredAll.filter(s=>!s.voided);
    const grp=(p)=>{ const a=nonVoid.filter(s=>s.payment===p); return {n:a.length,sum:a.reduce((x,s)=>x+net(s),0)}; };
    const foc=grp("foc");
    const payRows=PAYMENTS.filter(m=>!m.free).map(m=>({ ...m, ...grp(m.id) }));
    // The platforms' cut, so the printed sheet says what will actually be banked.
    const feeSum=nonVoid.filter(x=>payInfo(x.payment).fee).reduce((a,x)=>a+orderFee(x),0);
    const voidN=filteredAll.filter(s=>s.voided).length;
    const totalRev=payRows.reduce((a,r)=>a+r.sum,0); // excludes FOC + void
    const totalN=payRows.reduce((a,r)=>a+r.n,0);
    const html=`<h1>ປະຫວັດການຂາຍ / Sales History</h1>
    <div class="sub">${esc(label)} &nbsp;·&nbsp; ${filteredAll.length} ໃບ / bills &nbsp;·&nbsp; ພິມ ${new Date().toLocaleString("en-GB")}</div>
    <table><thead><tr><th>ປະເພດການຈ່າຍ / Payment type</th><th class="num">ໃບ / Bills</th><th class="num">ຈຳນວນ / Amount</th></tr></thead><tbody>
      ${payRows.map(r=>`<tr><td>${r.icon} ${r.full} / ${r.en}</td><td class="num">${r.n}</td><td class="num">${formatKip(r.sum)}</td></tr>`).join("")}
      <tr><td>🎁 FOC / ຟຣີ</td><td class="num">${foc.n}</td><td class="num">—</td></tr>
      <tr><td>🚫 ຍົກເລີກ / Void</td><td class="num">${voidN}</td><td class="num">—</td></tr>
      ${feeSum>0?`<tr><td>− ຄ່າຄອມແອັບສົ່ງ / Delivery commission</td><td class="num">—</td><td class="num">-${formatKip(feeSum)}</td></tr>`:""}
    </tbody><tfoot><tr><th>ລວມຂາຍສຸດທິ / Net sales</th><th class="num">${totalN}</th><th class="num">${formatKip(totalRev)}</th></tr>
    ${feeSum>0?`<tr><th>ຮ້ານຈະໄດ້ຮັບ / Payout after commission</th><th class="num"></th><th class="num">${formatKip(totalRev-feeSum)}</th></tr>`:""}</tfoot></table>
    <table><thead><tr><th>ວັນທີ/ເວລາ / Date-Time</th><th>ໃບບິນ / Bill</th><th>ພະນັກງານ / Cashier</th><th>ສິນຄ້າ / Items</th><th>ລູກຄ້າ / Customer</th><th>ຈ່າຍ / Pay</th><th class="num">ລວມ / Total</th></tr></thead>
    <tbody>${rows||`<tr><td colspan="7">ບໍ່ມີ / No data</td></tr>`}</tbody></table>`;
    setTimeout(()=>printReport(html),50);
  };

  return (
    <div style={{ padding:"20px 24px",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",background:"var(--page,#f0ece4)",minHeight:"100vh" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16,flexWrap:"wrap",gap:10 }}>
        <div><h1 style={{ margin:0,fontSize:22,fontWeight:700 }}>🧾 ປະຫວັດການຂາຍ</h1><div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>{todayOnly?"ມື້ນີ້ · ":""}{pool.length} ໃບ</div></div>
        <div style={{ display:"flex",gap:8 }}>
          <button onClick={syncNow} style={{ padding:"9px 14px",background:"var(--card,#fff)",color:"#2563eb",border:"1px solid #bfdbfe",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13 }}>🔄 Sync now</button>
          {!todayOnly&&<button onClick={printHistory} style={{ padding:"9px 16px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13 }}>🖨️ ພິມ / Print</button>}
        </div>
      </div>
      {syncMsg&&<div style={{ background:"#eff6ff",color:"#1d4ed8",border:"1px solid #bfdbfe",borderRadius:"calc(8px * var(--r,1))",padding:"8px 12px",fontSize:13,marginBottom:12 }}>{syncMsg}</div>}

      {/* Search & Date Filters */}
      <div style={{ display:"flex",gap:8,alignItems:"center",marginBottom:20,flexWrap:"wrap" }}>
        <input placeholder="🔍 ຄົ້ນຫາ ບິນ / ສິນຄ້າ / ຊື່ລູກຄ້າ..." value={search} onChange={e=>setSearch(e.target.value)} style={{ padding:"8px 14px",borderRadius:"calc(20px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:13,flex:1,minWidth:200 }} />
        <div style={{ display:todayOnly?"none":"flex",gap:6,alignItems:"center",flexWrap:"wrap" }}>
          <label style={{ fontSize:12,color:"var(--mute,#6b7280)",whiteSpace:"nowrap" }}>ວັນທີ່ເລີ່ມ:</label>
          <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} style={{ padding:"6px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:12 }} />
          <label style={{ fontSize:12,color:"var(--mute,#6b7280)",whiteSpace:"nowrap" }}>ວັນທີ່ສິ້ນ:</label>
          <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)} style={{ padding:"6px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:12 }} />
          {(dateFrom||dateTo)&&<button onClick={()=>{setDateFrom("");setDateTo("");}} style={{ padding:"6px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"#fee2e2",color:"var(--bad,#dc2626)",cursor:"pointer",fontSize:11,fontWeight:600 }}>ລຶບກັ່ນ</button>}
        </div>
      </div>

      {/* Status filter chips */}
      <div style={{ display:"flex",gap:6,marginBottom:16,flexWrap:"wrap" }}>
        {STATUS_CHIPS.map(([v,l])=>(
          <button key={v} onClick={()=>setStatusFilter(v)} style={{
            padding:"6px 12px",borderRadius:"calc(20px * var(--r,1))",border:"none",cursor:"pointer",fontSize:12,fontWeight:statusFilter===v?700:500,whiteSpace:"nowrap",
            background:statusFilter===v?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:statusFilter===v?"var(--gold,#f4d03f)":"var(--ink2,#374151)"
          }}>{l}</button>
        ))}
        <div style={{ marginLeft:"auto",display:"flex",alignItems:"center",gap:10 }}>
          <span style={{ display:"inline-flex",alignItems:"center",gap:5,fontSize:12,fontWeight:600,padding:"5px 10px",borderRadius:"calc(20px * var(--r,1))",
            background:pendingIds.length===0?"#dcfce7":"#fef3c7",color:pendingIds.length===0?"var(--ok,#16a34a)":"#b45309" }}
            title={pendingIds.length===0?"ທຸກໃບຖືກອັບໂຫຼດຂຶ້ນ Cloud ແລ້ວ":"ໃບທີ່ຍັງບໍ່ໄດ້ອັບໂຫຼດ (ຈະອັບເອງເມື່ອ online)"}>
            <span style={{ width:8,height:8,borderRadius:"50%",background:pendingIds.length===0?"var(--ok,#16a34a)":"#f59e0b" }} />
            {pendingIds.length===0?"☁️ ອັບໂຫຼດຄົບ / Synced":`⏳ ${pendingIds.length} ລໍຖ້າອັບໂຫຼດ / pending`}
          </span>
          <span style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>ພົບ {filtered.length} ໃບ</span>
        </div>
      </div>

      {/* Report include/exclude toggles (apply to the list AND the print) */}
      <div style={{ display:"flex",gap:8,marginBottom:16,flexWrap:"wrap",alignItems:"center" }}>
        <span style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>ໃສ່ໃນລາຍງານ / In report:</span>
        {[["🚫 ບໍ່ລວມ ຍົກເລີກ / Exclude Void",excludeVoid,setExcludeVoid],["🎁 ບໍ່ລວມ FOC / Exclude FOC",excludeFoc,setExcludeFoc]].map(([l,on,set])=>(
          <button key={l} onClick={()=>set(!on)} style={{
            padding:"6px 12px",borderRadius:"calc(20px * var(--r,1))",cursor:"pointer",fontSize:12,fontWeight:on?700:500,whiteSpace:"nowrap",
            border:on?"none":"1px solid var(--line,#e5e7eb)", background:on?"var(--bad,#dc2626)":"var(--card,#fff)", color:on?"#fff":"var(--ink2,#374151)"
          }}>{on?"✓ ":""}{l}</button>
        ))}
        <button onClick={()=>setSortDir(d=>d==="desc"?"asc":"desc")} style={{
          marginLeft:"auto",padding:"6px 12px",borderRadius:"calc(20px * var(--r,1))",cursor:"pointer",fontSize:12,fontWeight:600,whiteSpace:"nowrap",
          border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",color:"var(--ink2,#374151)"
        }}>{sortDir==="desc"?"🔽 ໃໝ່ສຸດກ່ອນ / Newest first":"🔼 ເກົ່າສຸດກ່ອນ / Oldest first"}</button>
      </div>
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",overflow:"hidden" }}>
        {filtered.length===0?<div style={{ padding:40,textAlign:"center",color:"var(--faint,#9ca3af)" }}>ຍັງບໍ່ມີ</div>:filtered.map((s,i)=>{
          const net=s.items.reduce((a,it)=>a+itemPrice(it)*it.qty,0)-(s.discount||0);
          const isFOC=!!payInfo(s.payment).free; const isVoid=s.voided; const pm=payInfo(s.payment);
          return(
            <div key={s.id} style={{ display:"flex",alignItems:"center",gap:10,padding:"10px 14px",borderBottom:i<filtered.length-1?"1px solid var(--soft,#f3f4f6)":"none",opacity:isVoid?0.5:1,background:isVoid?"#fff5f5":isFOC?"#f0fdf4":"var(--card,#fff)" }}>
              <div style={{ width:34,height:34,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",background:isVoid?"#fee2e2":pm.bg,fontSize:16 }}>
                {isVoid?"🚫":pm.icon}
              </div>
              <div style={{ flex:1,minWidth:0 }}>
                <div style={{ fontSize:13,fontWeight:600,display:"flex",alignItems:"center",gap:6 }}>
                  <span title={pendingSet.has(s.id)?"ລໍຖ້າອັບໂຫຼດ / Waiting to upload":"ອັບໂຫຼດຂຶ້ນ Cloud ແລ້ວ / Synced"}
                    style={{ width:9,height:9,borderRadius:"50%",flexShrink:0,background:pendingSet.has(s.id)?"#f59e0b":"var(--ok,#16a34a)" }} />
                  #{s.id.toUpperCase()}
                  {isVoid&&<span style={{ fontSize:10,background:"#fee2e2",color:"var(--bad,#dc2626)",padding:"1px 5px",borderRadius:3 }}>VOID</span>}
                  {isFOC&&<span style={{ fontSize:10,background:"#dcfce7",color:"var(--ok,#16a34a)",padding:"1px 5px",borderRadius:3 }}>FOC</span>}
                </div>
                <div style={{ fontSize:11,color:"var(--mute,#6b7280)" }}>{fmtDT(s.date)} · {s.cashier||"—"}</div>
                <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>
                  {s.items.map(it=>`${it.emoji}${it.name}×${it.qty}${(it.addons||[]).length>0?` (+${it.addons.length})`:""}`).join(" · ")}
                </div>
                {s.note&&<div style={{ fontSize:11,color:"var(--ink2,#374151)",fontWeight:600,whiteSpace:"pre-wrap",wordBreak:"break-word" }}>📝 {s.note}</div>}
                {dlvFee(s)>0&&<div data-dlv="bill" style={{ fontSize:12,color:"var(--ink2,#374151)" }}>🛵 ຄ່າຈັດສົ່ງ {formatKip(dlvFee(s))} · {dlvShop(s)?<>ຈ່າຍກັບຮ້ານ, ລູກຄ້າຈ່າຍລວມ <b>{formatKip(billDue(s))}</b></>:"ຈ່າຍກັບຄົນສົ່ງ"}</div>}
                {s.voidReason&&<div style={{ fontSize:11,color:"var(--bad,#dc2626)" }}>🚫 ເຫດຜົນ: {s.voidReason}</div>}
              </div>
              <div style={{ textAlign:"right",flexShrink:0 }}>
                <div style={{ fontSize:14,fontWeight:700,color:isVoid?"var(--faint,#9ca3af)":isFOC?"var(--ok,#16a34a)":"var(--price,#7c3aed)" }}>{isVoid?"—":isFOC?"FOC":formatKip(net)}</div>
                <div style={{ fontSize:11,color:"var(--mute,#6b7280)" }}>{pm.lao}{s.bank?` · ${s.bank}`:""}</div>
                {pm.fee&&!isVoid&&<div style={{ fontSize:10,color:pm.tint }}>ໄດ້ຮັບ {formatKip(orderPayout(s))}</div>}
              </div>
              <div style={{ display:"flex",gap:4 }}>
                <button onClick={()=>setTimeout(()=>printReceipt(s,shopInfo),50)} title="ພິມ" style={{ padding:"5px 8px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>🖨️</button>
                {!isVoid&&<button onClick={()=>setVoidTarget(s)} title="ຍົກເລີກ" style={{ padding:"5px 8px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>⚠️</button>}
                {isVoid&&role==="owner"&&<button onClick={()=>deleteBill(s)} title="ລຶບຖາວອນ / Remove (owner)" style={{ padding:"5px 8px",background:"var(--bad,#dc2626)",color:"#fff",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>🗑️</button>}
              </div>
            </div>
          );
        })}
      </div>
      {voidTarget&&<VoidModal order={voidTarget} shopInfo={shopInfo} onVoid={(r,print)=>voidOrder(voidTarget,r,print)} onClose={()=>setVoidTarget(null)} />}
    </div>
  );
}

// ============================================================
// ADMIN with Add-ons management
// ============================================================
function AdminView({ menu, setMenu, categories, setCategories, addons, setAddons, qrImage, setQrImage, shopInfo, setShopInfo, role, onResetTestData, onPushAll, feeCfg, onSaveFeeCfg, people }) {
  const [tab,setTab]=useState("menu");
  const [editItem,setEditItem]=useState(null);
  const [filterCat,setFilterCat]=useState("all");
  const [find,setFind]=useState("");
  const [form,setForm]=useState({name:"",nameLao:"",price:"",cat:categories[0]?.id||"bakery",emoji:"🍞",popular:false,image:""});
  const [showAdd,setShowAdd]=useState(false);
  const [editCat,setEditCat]=useState(null);
  const [showAddCat,setShowAddCat]=useState(false);
  const [catForm,setCatForm]=useState({id:"",label:"",labelEn:""});
  const [editAddon,setEditAddon]=useState(null);
  const [showAddAddon,setShowAddAddon]=useState(false);
  const [addonForm,setAddonForm]=useState({name:"",nameLao:"",price:"",group:"milk"});
  const [shopForm,setShopForm]=useState(shopInfo);
  const [fees,setFees]=useState(()=>({ ...FEE_CFG_DEFAULT, ...(feeCfg||{}) }));
  const [printerCfg,setPrinterCfg]=useState(()=>stor.get("printerConfig",PRINTER_DEFAULT));
  const [,setSoundTick]=useState(0); // force re-render when the sale-sound / alert toggles change
  const [pushMsg,setPushMsg]=useState("");
  const [backupMsg,setBackupMsg]=useState("");
  const fileRef=useRef(null); const editFileRef=useRef(null); const qrRef=useRef(null); const logoRef=useRef(null);

  const savePrinter=(patch)=>{ const next={...stor.get("printerConfig",PRINTER_DEFAULT),...patch}; setPrinterCfg(next); stor.set("printerConfig",next); };
  const testPrint=()=>{
    // Defer out of the click handler so the print setup runs on a clean tick
    // (matches the working POS path; avoids capturing the Admin screen).
    const order={
      id:"test01", date:new Date().toISOString(), cashier:ROLES[role]?.label||"—",
      payment:"cash", received:50000, discount:0, total:30000,
      items:[{emoji:"🥐",name:"Croissant",nameLao:"ຄວາຊ໊ອງ",price:15000,qty:2,addons:[]}],
    };
    setTimeout(()=>printReceipt(order, shopInfo), 50);
  };

  const handleImg=(e,target)=>{
    const f=e.target.files?.[0]; if(!f)return;
    if(f.size>8*1024*1024){alert("ຮູບໃຫຍ່ເກີນ 8MB / Image larger than 8MB");return;}
    const r=new FileReader();
    r.onload=async(ev)=>{
      // Always compress: the raw photo is never stored (see shrinkImage). QR codes
      // keep more detail so they stay scannable.
      const src=ev.target.result;
      const img=target==="qr"?await shrinkImage(src,640,0.85):await shrinkImage(src);
      // Menu photos go to Storage and only the URL is kept, so the menu blob stays
      // small enough to save on every device. Logo and QR are one each and stay
      // inline. uploadMenuPhoto returns the original data URL if it can't reach
      // the cloud, so picking a photo offline still works.
      if(target==="form")     setForm(x=>({...x,image:img}));
      else if(target==="edit")setEditItem(x=>({...x,image:img}));
      else if(target==="logo")setShopForm(x=>({...x,logo:img}));
      else{setQrImage(img);stor.set("qrImage",img);}
      if(target==="form"||target==="edit"){
        const url=await uploadMenuPhoto(img, target==="edit" ? (editItem?.id ?? `new-${Date.now()}`) : `new-${Date.now()}`);
        if(url!==img){ if(target==="form")setForm(x=>({...x,image:url})); else setEditItem(x=>({...x,image:url})); }
      }
    };
    r.readAsDataURL(f);
  };

  // setMenu is the synced setter — it stores locally AND uploads. It returns false if
  // the local write failed (full storage), which used to be swallowed so the edit
  // silently reverted on the next reload. Tell the user instead of losing their work.
  const saveMenu=(u)=>{ if(setMenu(u)===false){ alert("⚠️ ບັນທຶກບໍ່ໄດ້ — ພື້ນທີ່ເຕັມ.\nລຶບຮູບເມນູບາງອັນອອກ ແລ້ວລອງໃໝ່.\n\nCouldn't save — device storage is full.\nRemove some menu photos and try again."); return false; } return true; };
  const saveNew=()=>{ if(!form.name||!form.price)return; const u=[...menu,{id:Date.now(),...form,price:Number(form.price)}]; if(!saveMenu(u))return; setShowAdd(false); setForm({name:"",nameLao:"",price:"",cat:categories[0]?.id,emoji:"🍞",popular:false,image:""}); };
  const saveEdit=()=>{ const u=menu.map(m=>m.id===editItem.id?{...editItem,price:Number(editItem.price)}:m); if(!saveMenu(u))return; setEditItem(null); };
  const delItem=(id)=>{ if(!window.confirm("ລຶບ?"))return; const u=menu.filter(m=>m.id!==id); saveMenu(u); };

  const saveCat=()=>{
    const id=catForm.id||catForm.labelEn.toLowerCase().replace(/[^a-z0-9]/g,"_").slice(0,20);
    if(!catForm.label||!catForm.labelEn)return;
    if(!editCat&&categories.find(c=>c.id===id)){alert("ID ຊ້ຳ");return;}
    const u=editCat ? categories.map(c=>c.id===editCat.id?{id:editCat.id,label:catForm.label,labelEn:catForm.labelEn}:c) : [...categories,{id,label:catForm.label,labelEn:catForm.labelEn}];
    setCategories(u);setShowAddCat(false);setEditCat(null);setCatForm({id:"",label:"",labelEn:""});
  };
  const startEditCat=(c)=>{setEditCat(c);setCatForm({id:c.id,label:c.label,labelEn:c.labelEn});setShowAddCat(true);};
  const delCat=(id)=>{ const cnt=menu.filter(m=>m.cat===id).length; if(cnt>0){alert(`ມີ ${cnt} ເມນູ`);return;} if(!window.confirm("ລຶບ?"))return; const u=categories.filter(c=>c.id!==id); setCategories(u); };

  const saveAddon=()=>{
    if(!addonForm.name||!addonForm.price)return;
    const id=editAddon?.id || addonForm.name.toLowerCase().replace(/[^a-z0-9]/g,"_").slice(0,20)+"_"+Date.now().toString(36);
    const newAddon={id,...addonForm,price:Number(addonForm.price)};
    const u=editAddon ? addons.map(a=>a.id===editAddon.id?newAddon:a) : [...addons,newAddon];
    setAddons(u);setShowAddAddon(false);setEditAddon(null);
    setAddonForm({name:"",nameLao:"",price:"",group:"milk"});
  };
  const startEditAddon=(a)=>{setEditAddon(a);setAddonForm({name:a.name,nameLao:a.nameLao,price:a.price,group:a.group});setShowAddAddon(true);};
  const delAddon=(id)=>{ if(!window.confirm("ລຶບ?"))return; const u=addons.filter(a=>a.id!==id); setAddons(u); };

  const saveShop=()=>{setShopInfo(shopForm);alert("ບັນທຶກສຳເລັດ ✓");};
  // Blank or nonsense reads as 0% rather than NaN, which would poison every later sale.
  const saveFees=()=>{
    const clean={};
    PAYMENTS.filter(m=>m.fee).forEach(m=>{ clean[m.id]=Math.min(100,Math.max(0,Number(fees[m.id])||0)); });
    setFees(clean); onSaveFeeCfg(clean); alert("ບັນທຶກຄ່າຄອມສຳເລັດ ✓");
  };

  // Every word must appear, in any order, in the English or Lao name; a number of
  // three digits or more also finds prices. The category buttons count what was found.
  const words=plainText(find).split(" ").filter(Boolean);
  const found=!words.length?menu:menu.filter(m=>{ const t=plainText(`${m.name||""} ${m.nameLao||""}`); return words.every(w=>{ const n=w.replace(/,/g,""); return t.includes(w)||(/^\d{3,}$/.test(n)&&String(m.price).startsWith(n)); }); });
  const filtered=filterCat==="all"?found:filterCat==="__hidden__"?found.filter(m=>m.hidden):found.filter(m=>m.cat===filterCat);
  const hiddenCount=found.filter(m=>m.hidden).length;
  const toggleHidden=(id)=>saveMenu(menu.map(m=>m.id===id?{...m,hidden:!m.hidden}:m));
  const inpStyle={width:"100%",padding:"8px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:14,boxSizing:"border-box"};

  return (
    <div style={{ padding:"20px 24px",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",background:"var(--page,#f0ece4)",minHeight:"100vh" }}>
      <h1 style={{ margin:"0 0 4px",fontSize:22,fontWeight:700 }}>⚙️ ຈັດການລະບົບ</h1>
      <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:16 }}>Admin Settings</div>
      <div style={{ display:"flex",gap:4,marginBottom:16,background:"var(--card,#fff)",padding:4,borderRadius:"calc(10px * var(--r,1))",width:"fit-content",flexWrap:"wrap" }}>
        {[["menu","🍞 ເມນູ"],["categories","📂 ໝວດ"],["addons","✨ Add-ons"],["settings","🏪 ຮ້ານ"],["qr","📲 QR"],["printer","🖨️ ເຄື່ອງພິມ"],["notify","🔔 ແຈ້ງເຕືອນ"],...(role==="owner"?[["people","🔑 ຜູ້ໃຊ້"],["system","⚙️ ລະບົບ"]]:[])].map(([v,l])=>(
          <button key={v} onClick={()=>setTab(v)} style={{ padding:"8px 14px",borderRadius:"calc(8px * var(--r,1))",border:"none",cursor:"pointer",background:tab===v?"var(--bar,#1a1a2e)":"transparent",color:tab===v?"var(--gold,#f4d03f)":"var(--ink2,#374151)",fontWeight:tab===v?700:500,fontSize:13 }}>{l}</button>
        ))}
      </div>

      {tab==="menu"&&(
        <>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12,gap:8,flexWrap:"wrap" }}>
            <div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>{menu.length} ລາຍການ</div>
            <div style={{ display:"flex",gap:8 }}>
              <button onClick={()=>{ if(onPushAll && window.confirm("ສົ່ງເມນູ, ໝວດ, Add-ons ແລະ ຂໍ້ມູນຮ້ານ ປັດຈຸບັນ ໄປໃຫ້ທຸກອຸປະກອນ?\n\nPush current menu, categories, add-ons & shop info to ALL devices?")){ onPushAll(); alert("✅ ສົ່ງຂຶ້ນ Cloud ແລ້ວ.\nອຸປະກອນອື່ນຈະອັບເດດພາຍໃນ ~10 ວິນາທີ.\nPushed — other devices update within ~10s."); } }} style={{ padding:"10px 16px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }} title="ສົ່ງເມນູໄປໃຫ້ທຸກອຸປະກອນ">📤 ສົ່ງໄປທຸກເຄື່ອງ</button>
              <button onClick={()=>{ const r=exportMenuCsv(menu,categories);
                  alert(r.ok ? `✓ ດາວໂຫຼດແລ້ວ / Saved\n${r.name}\n${r.rows} ລາຍການ — ເປີດດ້ວຍ Excel ຫຼື Numbers`
                             : "❌ ດາວໂຫຼດບໍ່ໄດ້ / Download failed — ລອງເປີດໃນ browser ແທນ app"); }}
                style={{ padding:"10px 16px",background:"var(--card,#fff)",color:"var(--ink,#1a1a2e)",border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }} title="ດາວໂຫຼດລາຄາເມນູເປັນ CSV ສຳລັບພິມປ້າຍລາຄາ">🏷️ ລາຄາ CSV</button>
              <button onClick={()=>setShowAdd(!showAdd)} style={{ padding:"10px 18px",background:"var(--hi,#f4d03f)",color:"var(--ink,#1a1a2e)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>+ ເພີ່ມ</button>
            </div>
          </div>
          {showAdd&&(
            <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:18,border:"1px solid var(--line,#e5e7eb)",marginBottom:14 }}>
              <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:10 }}>
                {[["ຊື່ (EN)","name","text"],["ຊື່ (ລາວ)","nameLao","text"],["ລາຄາ (₭)","price","number"],["Emoji","emoji","text"]].map(([l,k,t])=>(
                  <div key={k}><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>{l}</div><input type={t} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} style={inpStyle} /></div>
                ))}
                <div><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ໝວດໝູ່</div>
                  <select value={form.cat} onChange={e=>setForm({...form,cat:e.target.value})} style={inpStyle}>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>
                </div>
                <div>
                  <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ຮູບ</div>
                  <input ref={fileRef} type="file" accept="image/*" onChange={e=>handleImg(e,"form")} style={{ display:"none" }} />
                  <button onClick={()=>fileRef.current?.click()} style={{ ...inpStyle,background:"#f9f9f9",border:"1px dashed var(--line2,#d1d5db)",cursor:"pointer",textAlign:"center" }}>📷 {form.image?"ປ່ຽນ":"ອັບໂຫຼດ"}</button>
                </div>
                <div style={{ display:"flex",alignItems:"center",gap:8,paddingTop:20 }}>
                  {form.image&&<img src={form.image} alt="" style={{ width:44,height:44,borderRadius:"calc(8px * var(--r,1))",objectFit:"cover" }} />}
                  <label style={{ display:"flex",alignItems:"center",gap:6,cursor:"pointer",fontSize:13 }}>
                    <input type="checkbox" checked={form.popular} onChange={e=>setForm({...form,popular:e.target.checked})} />🔥 ຂາຍດີ
                  </label>
                </div>
              </div>
              <div style={{ display:"flex",gap:8,marginTop:12 }}>
                <button onClick={saveNew} style={{ padding:"10px 18px",background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>ບັນທຶກ</button>
                <button onClick={()=>setShowAdd(false)} style={{ padding:"10px 18px",background:"var(--soft,#f3f4f6)",border:"none",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer" }}>ຍົກເລີກ</button>
              </div>
            </div>
          )}
          <div style={{ display:"flex",gap:8,marginBottom:12 }}>
            {/* A new search looks through the whole menu, whichever category was open. */}
            <input type="search" aria-label="search menu" value={find} onChange={e=>{ setFind(e.target.value); setFilterCat("all"); }} placeholder="🔍 ຄົ້ນຫາເມນູ: ຊື່ລາວ, ອັງກິດ ຫຼື ລາຄາ" autoComplete="off" style={{ flex:1,minWidth:0,minHeight:48,padding:"8px 14px",borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",background:"var(--card,#fff)",color:"var(--ink,#1a1a2e)",fontSize:16,boxSizing:"border-box",fontFamily:"inherit" }} />
            {find&&<button onClick={()=>{ setFind(""); setFilterCat("all"); }} style={{ minHeight:48,padding:"0 16px",borderRadius:"calc(10px * var(--r,1))",border:"none",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",fontSize:14,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap",fontFamily:"inherit" }}>✕ ລ້າງ</button>}
          </div>
          <div data-cats="menu" style={{ display:"flex",gap:6,marginBottom:12,flexWrap:"wrap" }}>
            <button onClick={()=>setFilterCat("all")} style={{ padding:"6px 12px",borderRadius:"calc(20px * var(--r,1))",border:"none",cursor:"pointer",background:filterCat==="all"?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:filterCat==="all"?"var(--gold,#f4d03f)":"var(--ink2,#374151)",fontSize:13 }}>ທັງໝົດ ({found.length})</button>
            {categories.filter(c=>!words.length||found.some(m=>m.cat===c.id)).map(c=>(
              <button key={c.id} onClick={()=>setFilterCat(c.id)} style={{ padding:"6px 12px",borderRadius:"calc(20px * var(--r,1))",border:"none",cursor:"pointer",background:filterCat===c.id?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:filterCat===c.id?"var(--gold,#f4d03f)":"var(--ink2,#374151)",fontSize:13 }}>{c.label} ({found.filter(m=>m.cat===c.id).length})</button>
            ))}
            {hiddenCount>0&&<button onClick={()=>setFilterCat("__hidden__")} style={{ padding:"6px 12px",borderRadius:"calc(20px * var(--r,1))",border:"none",cursor:"pointer",background:filterCat==="__hidden__"?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:filterCat==="__hidden__"?"var(--gold,#f4d03f)":"var(--ink2,#374151)",fontSize:13 }}>⏸️ ພັກຂາຍ ({hiddenCount})</button>}
          </div>
          <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",overflow:"hidden" }}>
            {filtered.length===0&&<div style={{ padding:"28px 14px",textAlign:"center",fontSize:14,color:"var(--mute,#6b7280)" }}>{words.length?`ບໍ່ພົບເມນູ “${find.trim()}”`:"ຍັງບໍ່ມີເມນູໃນໝວດນີ້"}</div>}
            {filtered.map((item,idx)=>(
              editItem?.id===item.id?(
                <div key={item.id} style={{ padding:"12px 14px",background:"#f0f9ff",borderBottom:"1px solid var(--line,#e5e7eb)" }}>
                  <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:8 }}>
                    {[["name","text"],["nameLao","text"],["price","number"],["emoji","text"]].map(([k,t])=>(
                      <input key={k} type={t} value={editItem[k]} onChange={e=>setEditItem({...editItem,[k]:e.target.value})} style={{ padding:"6px 8px",borderRadius:"calc(6px * var(--r,1))",border:"1px solid #bfdbfe",fontSize:13 }} />
                    ))}
                    <select value={editItem.cat} onChange={e=>setEditItem({...editItem,cat:e.target.value})} style={{ padding:"6px 8px",borderRadius:"calc(6px * var(--r,1))",border:"1px solid #bfdbfe",fontSize:13 }}>
                      {categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                    {GROUPED_CATEGORIES.includes(editItem.cat)&&<select value={editItem.group||""} onChange={e=>setEditItem({...editItem,group:e.target.value})} style={{ padding:"6px 8px",borderRadius:"calc(6px * var(--r,1))",border:"1px solid #bfdbfe",fontSize:13 }}>
                      <option value="">ກຸ່ມ: ອັດຕະໂນມັດ ({MENU_GROUPS.find(g=>g.id===menuGroup({...editItem,group:""}))?.label})</option>
                      {MENU_GROUPS.map(g=><option key={g.id} value={g.id}>{g.label}</option>)}
                    </select>}
                    <input ref={editFileRef} type="file" accept="image/*" onChange={e=>handleImg(e,"edit")} style={{ display:"none" }} />
                    <button onClick={()=>editFileRef.current?.click()} style={{ padding:"6px 8px",background:"var(--card,#fff)",border:"1px solid #bfdbfe",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:12 }}>📷 {editItem.image?"ປ່ຽນ":"ເພີ່ມ"}</button>
                    <label style={{ display:"flex",alignItems:"center",gap:6,fontSize:12,cursor:"pointer" }}>
                      <input type="checkbox" checked={editItem.popular} onChange={e=>setEditItem({...editItem,popular:e.target.checked})} />🔥
                    </label>
                    <label style={{ display:"flex",alignItems:"center",gap:6,fontSize:12,cursor:"pointer" }}>
                      <input type="checkbox" checked={!!editItem.hidden} onChange={e=>setEditItem({...editItem,hidden:e.target.checked})} />ພັກຂາຍ
                    </label>
                  </div>
                  {editItem.image&&<div style={{ marginTop:8,display:"flex",alignItems:"center",gap:8 }}><img src={editItem.image} alt="" style={{ width:56,height:56,borderRadius:"calc(8px * var(--r,1))",objectFit:"cover" }} /><button onClick={()=>setEditItem({...editItem,image:""})} style={{ padding:"4px 8px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>ລຶບຮູບ</button></div>}
                  <div style={{ display:"flex",gap:8,marginTop:8 }}>
                    <button onClick={saveEdit} style={{ padding:"6px 14px",background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:600 }}>ບັນທຶກ</button>
                    <button onClick={()=>setEditItem(null)} style={{ padding:"6px 14px",background:"var(--soft,#f3f4f6)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:13 }}>ຍົກເລີກ</button>
                  </div>
                </div>
              ):(
                <div key={item.id} style={{ opacity:item.hidden?0.55:1,display:"flex",flexWrap:"wrap",alignItems:"center",gap:10,padding:"9px 14px",borderBottom:idx<filtered.length-1?"1px solid var(--soft,#f3f4f6)":"none" }}>
                  {item.image?<img src={item.image} alt={item.name} style={{ width:38,height:38,borderRadius:"calc(7px * var(--r,1))",objectFit:"cover" }} />:<span style={{ fontSize:20,width:38,textAlign:"center" }}>{item.emoji}</span>}
                  <div style={{ flex:"1 1 200px",minWidth:0 }}>
                    <div style={{ fontSize:13,fontWeight:600 }}>{item.name}{item.popular&&<span style={{ marginLeft:5,fontSize:9,background:"#fef3c7",color:"var(--amber,#d97706)",padding:"1px 5px",borderRadius:3 }}>🔥</span>}{ADDON_CATEGORIES.includes(item.cat)&&<span style={{ marginLeft:4,fontSize:9,background:"var(--price-soft,#ede9fe)",color:"var(--price,#7c3aed)",padding:"1px 5px",borderRadius:3 }}>✨</span>}</div>
                    <div style={{ fontSize:11,color:"var(--mute,#6b7280)" }}>{item.nameLao}</div>
                  </div>
                  <span style={{ fontSize:11,color:"var(--mute,#6b7280)",background:"var(--soft,#f3f4f6)",padding:"2px 7px",borderRadius:4 }}>{categories.find(c=>c.id===item.cat)?.labelEn||item.cat}</span>
                  <span style={{ fontSize:13,fontWeight:700,color:"var(--price,#7c3aed)",minWidth:85,textAlign:"right" }}>{formatKip(item.price)}</span>
                  <button onClick={()=>toggleHidden(item.id)} title={item.hidden?"ເປີດຂາຍຄືນ / sell again":"ພັກຂາຍ / pause"} style={{ padding:"5px 10px",background:item.hidden?"#dcfce7":"var(--soft,#f3f4f6)",color:item.hidden?"#166534":"var(--ink2,#374151)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11,fontWeight:600,whiteSpace:"nowrap" }}>{item.hidden?"▶️ ເປີດຂາຍ":"⏸️ ພັກ"}</button>
                  <button onClick={()=>setEditItem({...item})} style={{ padding:"5px 10px",background:"var(--price-soft,#ede9fe)",color:"var(--price,#7c3aed)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11,fontWeight:600 }}>✏️</button>
                  <button onClick={()=>delItem(item.id)} style={{ padding:"5px 10px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>🗑</button>
                </div>
              )
            ))}
          </div>
        </>
      )}

      {tab==="categories"&&(
        <>
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:12 }}>
            <div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>{categories.length} ໝວດໝູ່</div>
            <button onClick={()=>{setEditCat(null);setCatForm({id:"",label:"",labelEn:""});setShowAddCat(!showAddCat);}} style={{ padding:"10px 18px",background:"var(--hi,#f4d03f)",color:"var(--ink,#1a1a2e)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>+ ເພີ່ມ</button>
          </div>
          {showAddCat&&(
            <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:18,border:"1px solid var(--line,#e5e7eb)",marginBottom:14 }}>
              <div style={{ fontWeight:600,marginBottom:12,fontSize:14 }}>{editCat?"✏️ ແກ້ໄຂ":"+ ໃໝ່"}</div>
              <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:10 }}>
                <div><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ຊື່ (ລາວ + emoji)</div><input value={catForm.label} onChange={e=>setCatForm({...catForm,label:e.target.value})} placeholder="🍦 ໄອສຄຣີມ" style={inpStyle} /></div>
                <div><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ຊື່ (EN)</div><input value={catForm.labelEn} onChange={e=>setCatForm({...catForm,labelEn:e.target.value})} placeholder="Ice Cream" style={inpStyle} /></div>
                {!editCat&&<div><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ID (auto)</div><input value={catForm.id} onChange={e=>setCatForm({...catForm,id:e.target.value})} placeholder="ice_cream" style={inpStyle} /></div>}
              </div>
              <div style={{ display:"flex",gap:8,marginTop:12 }}>
                <button onClick={saveCat} style={{ padding:"10px 18px",background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>ບັນທຶກ</button>
                <button onClick={()=>{setShowAddCat(false);setEditCat(null);}} style={{ padding:"10px 18px",background:"var(--soft,#f3f4f6)",border:"none",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer" }}>ຍົກເລີກ</button>
              </div>
            </div>
          )}
          <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",overflow:"hidden" }}>
            {categories.map((c,i)=>(
              <div key={c.id} style={{ display:"flex",alignItems:"center",gap:12,padding:"12px 16px",borderBottom:i<categories.length-1?"1px solid var(--soft,#f3f4f6)":"none" }}>
                <span style={{ fontSize:22 }}>{c.label.split(" ")[0]}</span>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:14,fontWeight:600 }}>{c.label}{ADDON_CATEGORIES.includes(c.id)&&<span style={{ marginLeft:6,fontSize:10,background:"var(--price-soft,#ede9fe)",color:"var(--price,#7c3aed)",padding:"1px 6px",borderRadius:3 }}>✨ Add-ons</span>}</div>
                  <div style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>{c.labelEn} · <code style={{ fontSize:11 }}>{c.id}</code></div>
                </div>
                <span style={{ fontSize:12,color:"var(--mute,#6b7280)",background:"var(--soft,#f3f4f6)",padding:"2px 8px",borderRadius:4 }}>{menu.filter(m=>m.cat===c.id).length} ເມນູ</span>
                <button onClick={()=>startEditCat(c)} style={{ padding:"6px 10px",background:"var(--price-soft,#ede9fe)",color:"var(--price,#7c3aed)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11,fontWeight:600 }}>✏️</button>
                <button onClick={()=>delCat(c.id)} style={{ padding:"6px 10px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>🗑</button>
              </div>
            ))}
          </div>
        </>
      )}

      {tab==="addons"&&(
        <>
          <div style={{ background:"var(--price-soft,#ede9fe)",border:"1px solid #c4b5fd",borderRadius:"calc(10px * var(--r,1))",padding:12,marginBottom:14,fontSize:13,color:"#5b21b6" }}>
            ℹ️ Add-ons ຈະສະແດງເປັນ modal ໃຫ້ລູກຄ້າເລືອກ ເມື່ອກົດເມນູໃນໝວດເຄື່ອງດື່ມ: <b>ກາເຟ ☕</b>, <b>ມັດຊາ 🍵</b>, <b>ສະມູດທີ 🥤</b> ແລະ <b>ເຄື່ອງດື່ມ 🧃</b>
          </div>
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:12 }}>
            <div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>{addons.length} Add-ons</div>
            <button onClick={()=>{setEditAddon(null);setAddonForm({name:"",nameLao:"",price:"",group:"milk"});setShowAddAddon(!showAddAddon);}} style={{ padding:"10px 18px",background:"var(--hi,#f4d03f)",color:"var(--ink,#1a1a2e)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>+ ເພີ່ມ</button>
          </div>
          {showAddAddon&&(
            <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:18,border:"1px solid var(--line,#e5e7eb)",marginBottom:14 }}>
              <div style={{ fontWeight:600,marginBottom:12,fontSize:14 }}>{editAddon?"✏️ ແກ້ໄຂ Add-on":"+ Add-on ໃໝ່"}</div>
              <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:10 }}>
                <div><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ຊື່ (EN)</div><input value={addonForm.name} onChange={e=>setAddonForm({...addonForm,name:e.target.value})} placeholder="Oat Milk" style={inpStyle} /></div>
                <div><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ຊື່ (ລາວ)</div><input value={addonForm.nameLao} onChange={e=>setAddonForm({...addonForm,nameLao:e.target.value})} placeholder="ນົມໂອ໋ດ" style={inpStyle} /></div>
                <div><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ລາຄາ (₭)</div><input type="number" value={addonForm.price} onChange={e=>setAddonForm({...addonForm,price:e.target.value})} style={inpStyle} /></div>
                <div><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:3 }}>ກຸ່ມ</div>
                  <select value={addonForm.group} onChange={e=>setAddonForm({...addonForm,group:e.target.value})} style={inpStyle}>
                    {Object.entries(ADDON_GROUPS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ display:"flex",gap:8,marginTop:12 }}>
                <button onClick={saveAddon} style={{ padding:"10px 18px",background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>ບັນທຶກ</button>
                <button onClick={()=>{setShowAddAddon(false);setEditAddon(null);}} style={{ padding:"10px 18px",background:"var(--soft,#f3f4f6)",border:"none",borderRadius:"calc(8px * var(--r,1))",cursor:"pointer" }}>ຍົກເລີກ</button>
              </div>
            </div>
          )}
          {Object.entries(ADDON_GROUPS).map(([groupId,groupLabel])=>{
            const groupAddons=addons.filter(a=>a.group===groupId);
            if(groupAddons.length===0)return null;
            return(
              <div key={groupId} style={{ marginBottom:14 }}>
                <div style={{ fontSize:13,fontWeight:700,marginBottom:6,color:"var(--ink,#1a1a2e)" }}>{groupLabel}</div>
                <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",overflow:"hidden" }}>
                  {groupAddons.map((a,i)=>(
                    <div key={a.id} style={{ display:"flex",alignItems:"center",gap:10,padding:"10px 14px",borderBottom:i<groupAddons.length-1?"1px solid var(--soft,#f3f4f6)":"none" }}>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:13,fontWeight:600 }}>{a.name}</div>
                        <div style={{ fontSize:11,color:"var(--mute,#6b7280)" }}>{a.nameLao}</div>
                      </div>
                      <span style={{ fontSize:13,fontWeight:700,color:"var(--price,#7c3aed)" }}>+{formatKip(a.price)}</span>
                      <button onClick={()=>startEditAddon(a)} style={{ padding:"5px 10px",background:"var(--price-soft,#ede9fe)",color:"var(--price,#7c3aed)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11,fontWeight:600 }}>✏️</button>
                      <button onClick={()=>delAddon(a.id)} style={{ padding:"5px 10px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(6px * var(--r,1))",cursor:"pointer",fontSize:11 }}>🗑</button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {addons.length===0&&<div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:40,textAlign:"center",color:"var(--faint,#9ca3af)" }}>ຍັງບໍ່ມີ Add-ons</div>}
        </>
      )}

      {tab==="settings"&&(
        <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:20,border:"1px solid var(--line,#e5e7eb)" }}>
          <div style={{ fontSize:15,fontWeight:700,marginBottom:16 }}>🏪 ຂໍ້ມູນຮ້ານ (ໃບບິນ)</div>
          <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:12 }}>
            {[["ຊື່ຮ້ານ (EN)","name"],["ຊື່ຮ້ານ (ລາວ)","nameLao"],["ທີ່ຢູ່ (EN)","addressEn"],["ທີ່ຢູ່ (ລາວ)","address"],["ເມືອງ","city"],["ເບີໂທ","phone"],["ຂໍ້ຄວາມທ້າຍໃບ","footer"]].map(([l,k])=>(
              <div key={k}><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>{l}</div><input value={shopForm[k]||""} onChange={e=>setShopForm({...shopForm,[k]:e.target.value})} style={inpStyle} /></div>
            ))}
          </div>
          <div style={{ borderTop:"1px solid var(--line,#e5e7eb)",marginTop:18,paddingTop:16 }}>
            <div style={{ fontSize:14,fontWeight:600,marginBottom:4 }}>🖼️ ໂລໂກ້ຮ້ານ / Shop Logo</div>
            <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginBottom:10 }}>ພິມຢູ່ຫົວໃບບິນ (ໂໝດ Dialog/ຮູບພາບເທົ່ານັ້ນ) · Prints at top of receipt (image/dialog mode only)</div>
            {shopForm.logo?(
              <div style={{ display:"flex",alignItems:"center",gap:16 }}>
                <img src={shopForm.logo} alt="logo" style={{ width:110,height:110,borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",objectFit:"contain",background:"var(--panel,#f9f6f0)" }} />
                <div>
                  <div style={{ fontSize:13,color:"var(--ok,#16a34a)",fontWeight:600,marginBottom:8 }}>✓ ຕັ້ງຄ່າແລ້ວ</div>
                  <button onClick={()=>logoRef.current?.click()} style={{ padding:"8px 14px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:600,cursor:"pointer",marginRight:8,fontSize:12 }}>ປ່ຽນ</button>
                  <button onClick={()=>setShopForm(x=>({...x,logo:""}))} style={{ padding:"8px 14px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:600,cursor:"pointer",fontSize:12 }}>ລຶບ</button>
                </div>
              </div>
            ):(
              <button onClick={()=>logoRef.current?.click()} style={{ padding:24,background:"var(--panel,#f9f6f0)",border:"2px dashed var(--line2,#d1d5db)",borderRadius:"calc(12px * var(--r,1))",cursor:"pointer",width:"100%",textAlign:"center" }}>
                <div style={{ fontSize:32,marginBottom:6 }}>🖼️</div><div style={{ fontSize:14,fontWeight:600 }}>ອັບໂຫຼດ ໂລໂກ້ / Upload Logo</div>
              </button>
            )}
            <input ref={logoRef} type="file" accept="image/*" onChange={e=>handleImg(e,"logo")} style={{ display:"none" }} />
            <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginTop:8 }}>💡 ໃຊ້ຮູບຂາວດຳ ຊັດເຈນ ຈະພິມໄດ້ດີທີ່ສຸດ · Use a clear black &amp; white logo for best thermal print</div>
          </div>
          <div style={{ borderTop:"1px solid var(--line,#e5e7eb)",marginTop:18,paddingTop:16 }}>
            <div style={{ fontSize:14,fontWeight:600,marginBottom:4 }}>🛵 ຄ່າຄອມແອັບສົ່ງ / Delivery commission</div>
            <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginBottom:10 }}>
              ເປີເຊັນທີ່ແອັບຫັກຈາກຍອດບິນ · ບິນເກົ່າຈະບໍ່ປ່ຽນ, ໃຊ້ອັດຕາຂອງມື້ທີ່ຂາຍ
              <br/>Rate each platform keeps. Past bills keep the rate they were rung up at.
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12 }}>
              {PAYMENTS.filter(m=>m.fee).map(m=>(
                <div key={m.id}>
                  <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>{m.icon} {m.full}</div>
                  <div style={{ display:"flex",alignItems:"center",gap:6 }}>
                    <input type="number" min="0" max="100" step="0.5" disabled={role!=="owner"}
                      value={fees[m.id]}
                      onChange={e=>setFees({...fees,[m.id]:e.target.value===""?"":Number(e.target.value)})}
                      style={{ ...inpStyle,width:90,background:role==="owner"?"var(--card,#fff)":"var(--soft,#f3f4f6)" }} />
                    <span style={{ fontSize:14,fontWeight:700,color:m.tint }}>%</span>
                  </div>
                </div>
              ))}
            </div>
            {role==="owner"
              ? <button onClick={saveFees} style={{ marginTop:12,padding:"9px 18px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13 }}>💾 ບັນທຶກຄ່າຄອມ</button>
              : <div style={{ marginTop:10,fontSize:11,color:"var(--faint,#9ca3af)" }}>🔒 ແກ້ໄຂໄດ້ສະເພາະເຈົ້າຂອງ / Owner only</div>}
          </div>
          <button onClick={saveShop} style={{ marginTop:16,padding:"12px 24px",background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>💾 ບັນທຶກ</button>
        </div>
      )}

      {tab==="qr"&&(
        <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:20,border:"1px solid var(--line,#e5e7eb)" }}>
          <div style={{ fontSize:15,fontWeight:700,marginBottom:14 }}>📲 QR Code</div>
          <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:10,marginBottom:16 }}>
            {[["ທະນາຄານ","qrBank"],["ຊື່ບັນຊີ","qrAccount"],["ເລກບັນຊີ","qrNumber"]].map(([l,k])=>(
              <div key={k}><div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>{l}</div><input value={shopForm[k]||""} onChange={e=>setShopForm({...shopForm,[k]:e.target.value})} style={inpStyle} /></div>
            ))}
          </div>
          <button onClick={saveShop} style={{ marginBottom:20,padding:"10px 20px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer" }}>💾 ບັນທຶກ</button>
          <div style={{ borderTop:"1px solid var(--line,#e5e7eb)",paddingTop:16 }}>
            <div style={{ fontSize:14,fontWeight:600,marginBottom:10 }}>ຮູບ QR</div>
            {qrImage?(
              <div style={{ display:"flex",alignItems:"center",gap:16 }}>
                <img src={qrImage} alt="QR" style={{ width:160,height:160,borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",objectFit:"cover" }} />
                <div>
                  <div style={{ fontSize:13,color:"var(--ok,#16a34a)",fontWeight:600,marginBottom:8 }}>✓ ຕັ້ງຄ່າແລ້ວ</div>
                  <button onClick={()=>qrRef.current?.click()} style={{ padding:"8px 14px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:600,cursor:"pointer",marginRight:8,fontSize:12 }}>ປ່ຽນ</button>
                  <button onClick={()=>{setQrImage("");stor.set("qrImage","");}} style={{ padding:"8px 14px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:600,cursor:"pointer",fontSize:12 }}>ລຶບ</button>
                </div>
              </div>
            ):(
              <button onClick={()=>qrRef.current?.click()} style={{ padding:30,background:"var(--panel,#f9f6f0)",border:"2px dashed var(--line2,#d1d5db)",borderRadius:"calc(12px * var(--r,1))",cursor:"pointer",width:"100%",textAlign:"center" }}>
                <div style={{ fontSize:36,marginBottom:8 }}>📲</div><div style={{ fontSize:14,fontWeight:600 }}>ອັບໂຫຼດ QR</div>
              </button>
            )}
            <input ref={qrRef} type="file" accept="image/*" onChange={e=>handleImg(e,"qr")} style={{ display:"none" }} />
          </div>
        </div>
      )}

      {tab==="people"&&role==="owner"&&<PeopleTab {...people} />}

      {tab==="system"&&role==="owner"&&(
        <div>
          <div style={{ background:"var(--card,#fff)",borderRadius:"calc(14px * var(--r,1))",padding:20,border:"2px solid #bbf7d0",marginBottom:16 }}>
            <div style={{ fontSize:15,fontWeight:700,color:"var(--ok,#16a34a)",marginBottom:6 }}>💾 ສຳຮອງຂໍ້ມູນ / Backup your data</div>
            <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:14,lineHeight:1.7 }}>
              ດາວໂຫຼດຂໍ້ມູນທັງໝົດເກັບໄວ້ໃນເຄື່ອງ — ການຂາຍ, ລາຍຈ່າຍ, ພະນັກງານ, ສູດ, ເມນູ.<br/>
              <span style={{ color:"var(--ok,#16a34a)",fontWeight:600 }}>Downloads everything to this device. Do it weekly and keep the file somewhere safe.</span>
            </div>
            {backupMsg && <div style={{ fontSize:12,color:"#166534",background:"#f0fdf4",border:"1px solid #bbf7d0",borderRadius:"calc(8px * var(--r,1))",padding:"8px 10px",marginBottom:12,whiteSpace:"pre-line" }}>{backupMsg}</div>}
            <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
              <button onClick={()=>{ const r=exportBackup();
                  setBackupMsg(r.ok
                    ? `✓ ດາວໂຫຼດແລ້ວ / Saved: ${r.name}\n${Object.entries(r.counts).map(([k,v])=>`${k}: ${v}`).join(" · ")}`
                    : "❌ ດາວໂຫຼດບໍ່ໄດ້ / Download failed — try from a browser tab rather than the installed app."); }}
                style={{ padding:"12px 18px",background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(9px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13 }}>
                ⬇️ ດາວໂຫຼດຂໍ້ມູນທັງໝົດ / Download all data
              </button>
              <button onClick={()=>{ const r=exportSalesCsv();
                  setBackupMsg(r.ok ? `✓ ${r.name} — ${r.rows} ໃບ / bills` : "❌ ດາວໂຫຼດບໍ່ໄດ້ / Download failed"); }}
                style={{ padding:"12px 18px",background:"var(--card,#fff)",color:"var(--ink,#1a1a2e)",border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(9px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13 }}>
                📊 ການຂາຍ CSV / Sales for Excel
              </button>
            </div>
            <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginTop:10,lineHeight:1.6 }}>
              ໄຟລ໌ JSON ຄືສຳເນົາເຕັມ (ໃຊ້ກູ້ຄືນໄດ້) · CSV ສຳລັບ Excel<br/>
              The JSON file is the full copy for restoring; the CSV is for opening in Excel.
            </div>
          </div>
          <div style={{ background:"var(--card,#fff)",borderRadius:"calc(14px * var(--r,1))",padding:20,border:"2px solid #bfdbfe" }}>
            <div style={{ fontSize:15,fontWeight:700,color:"#2563eb",marginBottom:6 }}>🔄 Force Refresh (PWA)</div>
            <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:14,lineHeight:1.6 }}>
              ລຶບ cache ທັງໝົດ ແລະ ໂຫລດຂໍ້ມູນໃໝ່ຈາກ server.<br/>
              ບໍ່ຈຳເປັນ uninstall/reinstall app ອີກຕໍ່ໄປ.<br/>
              <span style={{ color:"#2563eb",fontWeight:600 }}>Clears PWA cache &amp; service workers. No need to uninstall &amp; reinstall app.</span>
            </div>
            <button onClick={async()=>{
              if(!window.confirm("Clear all PWA cache and refresh? You'll be back at the login screen."))return;
              try{ if(window.caches){ const names=await caches.keys(); await Promise.all(names.map(n=>caches.delete(n))); } }catch(e){}
              try{ if(navigator.serviceWorker){ const regs=await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r=>r.unregister())); } }catch(e){}
              window.location.replace(window.location.pathname+"?v="+Date.now());
            }} style={{ padding:"10px 18px",background:"#2563eb",color:"#fff",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13 }}>
              🔄 Force Refresh
            </button>
            <div style={{ marginTop:14,paddingTop:12,borderTop:"1px solid var(--line,#e5e7eb)",fontSize:13,color:"var(--ink2,#374151)" }}>
              ເວີຊັນ / Version: <span style={{ fontWeight:700,fontFamily:"monospace",color:"#111827" }}>{BUILD_VERSION}</span>
              <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginTop:2 }}>ຫຼັງ Force Refresh ໃຫ້ເຊັກວ່າເລກນີ້ກົງກັນທຸກເຄື່ອງ · After refresh, this number should match on every device.</div>
            </div>
          </div>

          <div style={{ background:"var(--card,#fff)",borderRadius:"calc(14px * var(--r,1))",padding:20,border:"2px solid #fecaca",marginTop:16 }}>
            <div style={{ fontSize:15,fontWeight:700,color:"var(--bad,#dc2626)",marginBottom:6 }}>⚠️ Danger Zone — ລ້າງຂໍ້ມູນທົດສອບ</div>
            <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:14,lineHeight:1.6 }}>
              ລຶບລາຍການຂາຍ, ກະ, ແລະ ລາຍຈ່າຍທັງໝົດ (ທັງໃນເຄື່ອງ ແລະ ໃນ Cloud).<br/>
              Menu, settings, QR ຈະຍັງຄົງຢູ່.<br/>
              <span style={{ color:"var(--bad,#dc2626)",fontWeight:600 }}>Wipes all sales / shifts / expenses (local + cloud). Menu &amp; settings stay.</span>
            </div>
            <button onClick={onResetTestData} style={{ padding:"10px 18px",background:"var(--bad,#dc2626)",color:"#fff",border:"none",borderRadius:"calc(8px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:13 }}>
              🗑️ Reset Test Data
            </button>
          </div>
        </div>
      )}

      {tab==="printer"&&(
        <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:20,border:"1px solid var(--line,#e5e7eb)" }}>
          <div style={{ fontSize:15,fontWeight:700,marginBottom:4 }}>🖨️ ຕັ້ງຄ່າເຄື່ອງພິມ</div>
          <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:18 }}>Printer Settings — Xprinter ຜ່ານ Bluetooth</div>

          {/* Paper width */}
          <div style={{ fontSize:13,fontWeight:600,marginBottom:8 }}>📏 ຄວາມກວ້າງເຈ້ຍ / Paper width</div>
          <div style={{ display:"flex",gap:10,marginBottom:20 }}>
            {[["58","58mm (ນ້ອຍ / small)"],["80","80mm (ມາດຕະຖານ / standard)"]].map(([v,l])=>(
              <button key={v} onClick={()=>savePrinter({paperWidth:v})} style={{ flex:1,padding:"12px 10px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:600,border:printerCfg.paperWidth===v?"2px solid var(--price,#7c3aed)":"1px solid var(--line,#e5e7eb)",background:printerCfg.paperWidth===v?"var(--price,#7c3aed)":"var(--card,#fff)",color:printerCfg.paperWidth===v?"#fff":"var(--ink2,#374151)" }}>{printerCfg.paperWidth===v?"✓ ":""}{l}</button>
            ))}
          </div>

          {/* Print mode */}
          <div style={{ fontSize:13,fontWeight:600,marginBottom:8 }}>⚙️ ວິທີພິມ / Print method</div>
          <div style={{ display:"flex",flexDirection:"column",gap:8,marginBottom:20 }}>
            {[
              ["dialog","📄 Android Print (RawBT)","ແນະນຳ · ຮອງຮັບພາສາລາວ · ມີໜ້າຈໍເລືອກ — Recommended, supports Lao"],
              ["rawbt","⚡ RawBT ໂດຍກົງ / Direct","ໄວ ບໍ່ມີໜ້າຈໍ · ຕົວອັກສອນລາຕິນ/ໂຕເລກ — Instant, no dialog, Latin/numbers"],
            ].map(([v,title,desc])=>(
              <button key={v} onClick={()=>savePrinter({mode:v})} style={{ textAlign:"left",padding:"12px 14px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",border:printerCfg.mode===v?"2px solid #16a34a":"1px solid var(--line,#e5e7eb)",background:printerCfg.mode===v?"#f0fdf4":"var(--card,#fff)" }}>
                <div style={{ fontSize:13,fontWeight:700,color:printerCfg.mode===v?"var(--ok,#16a34a)":"var(--ink2,#374151)" }}>{printerCfg.mode===v?"✓ ":""}{title}</div>
                <div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginTop:2 }}>{desc}</div>
              </button>
            ))}
          </div>

          {/* Print width tuner (image/Android Print mode) */}
          {(() => {
            const pw = Math.min(PRINT_WIDTH_MAX, Math.max(PRINT_WIDTH_MIN, Number(printerCfg.printWidth) || PRINTER_DEFAULT.printWidth));
            const setPw = (v) => savePrinter({ printWidth: Math.min(PRINT_WIDTH_MAX, Math.max(PRINT_WIDTH_MIN, v)) });
            return (
              <div style={{ marginBottom:20 }}>
                <div style={{ fontSize:13,fontWeight:600,marginBottom:4 }}>🔠 ຂະໜາດຕົວອັກສອນ / Text size <span style={{ fontWeight:400,color:"var(--faint,#9ca3af)" }}>(Android Print)</span></div>
                <div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginBottom:10,lineHeight:1.6 }}>ໜ້ອຍ = ຕົວອັກສອນໃຫຍ່ / Lower = bigger text · ຫຼາຍ = ຕົວອັກສອນນ້ອຍ / Higher = smaller text. <b>ໝາຍເຫດ:</b> ຄວາມກວ້າງເຕັມໜ້າເຈ້ຍ ຕັ້ງຢູ່ RawBT (Paper width = 80mm). Paper fill is set in RawBT, not here.</div>
                <div style={{ display:"flex",alignItems:"center",gap:10 }}>
                  <button onClick={()=>setPw(pw - PRINT_WIDTH_STEP)} style={{ width:46,height:46,borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",fontSize:22,fontWeight:700,cursor:"pointer" }}>−</button>
                  <div style={{ flex:1,textAlign:"center",padding:"10px 0",borderRadius:"calc(10px * var(--r,1))",background:"var(--soft,#f3f4f6)",fontWeight:700,fontSize:18,fontFamily:"monospace" }}>{pw}px</div>
                  <button onClick={()=>setPw(pw + PRINT_WIDTH_STEP)} style={{ width:46,height:46,borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",fontSize:22,fontWeight:700,cursor:"pointer" }}>＋</button>
                  <button onClick={()=>setPw(PRINTER_DEFAULT.printWidth)} title="Reset" style={{ padding:"0 12px",height:46,borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",fontSize:12,fontWeight:600,cursor:"pointer",color:"var(--mute,#6b7280)" }}>↺</button>
                </div>
              </div>
            );
          })()}

          {/* Test print */}
          <button onClick={testPrint} style={{ width:"100%",padding:14,background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:14,marginBottom:20 }}>
            🧾 ທົດສອບພິມ / Test Print
          </button>

          {/* Setup guide */}
          <div style={{ background:"#eff6ff",border:"1px solid #bfdbfe",borderRadius:"calc(10px * var(--r,1))",padding:14 }}>
            <div style={{ fontSize:13,fontWeight:700,color:"#1d4ed8",marginBottom:8 }}>📲 ການຕັ້ງຄ່າຄັ້ງທຳອິດ / One-time setup on the tablet</div>
            <ol style={{ margin:0,paddingLeft:18,fontSize:12,color:"var(--ink2,#374151)",lineHeight:1.9 }}>
              <li>ຕິດຕັ້ງແອັບ <b>RawBT</b> ຈາກ Google Play / Install <b>RawBT</b> from Google Play.</li>
              <li>ເປີດ Bluetooth ຂອງແທັບເລັດ ແລະ <b>ຈັບຄູ່ (pair)</b> ກັບ Xprinter / Pair the Xprinter in Android Bluetooth settings.</li>
              <li>ເປີດ RawBT → ເລືອກ Xprinter ເປັນເຄື່ອງພິມ / Open RawBT → select the Xprinter as its printer.</li>
              <li>ກັບມາທີ່ນີ້ ກົດ <b>ທົດສອບພິມ</b> / Come back here and tap <b>Test Print</b>.</li>
              <li>ຖ້າໃຊ້ "Android Print": ໃນໜ້າຈໍພິມ ເລືອກ <b>RawBT</b> ເປັນປາຍທາງ / In the print dialog pick <b>RawBT</b> as the destination.</li>
            </ol>
            <div style={{ fontSize:11,color:"var(--mute,#6b7280)",marginTop:10,lineHeight:1.6 }}>
              ℹ️ ເບຣົາເຊີບໍ່ສາມາດຕໍ່ Bluetooth ໂດຍກົງ — RawBT ເປັນຕົວເຊື່ອມລະຫວ່າງແອັບ ກັບ Xprinter.<br/>
              A browser can't reach Bluetooth directly; RawBT bridges the app to your Xprinter.
            </div>
          </div>
        </div>
      )}

      {tab==="notify"&&(
        <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:20,border:"1px solid var(--line,#e5e7eb)" }}>
          <div style={{ fontSize:15,fontWeight:700,marginBottom:4 }}>🔔 ຕັ້ງຄ່າແຈ້ງເຕືອນ</div>
          <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:18 }}>Notification Settings — ຕັ້ງແຍກແຕ່ລະເຄື່ອງ / set per device</div>

          {/* Sale sound toggle */}
          {(() => {
            const on = stor.get("soundOn", true);
            return (
              <div style={{ marginBottom:20 }}>
                <div style={{ fontSize:13,fontWeight:600,marginBottom:8 }}>🔔 ສຽງເມື່ອຂາຍ / Sale sound</div>
                <div style={{ display:"flex",gap:8 }}>
                  <button onClick={()=>{ stor.set("soundOn",!on); setSoundTick(t=>t+1); if(!on)playSaleSound(); }} style={{ flex:1,padding:"12px 10px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:700,border:"none",background:on?"var(--ok,#16a34a)":"var(--line,#e5e7eb)",color:on?"#fff":"var(--ink2,#374151)" }}>{on?"🔔 ເປີດ / On":"🔕 ປິດ / Off"}</button>
                  <button onClick={playSaleSound} style={{ padding:"12px 16px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:600,border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",color:"var(--ink2,#374151)" }}>▶️ ທົດສອບສຽງ / Test</button>
                </div>
                <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginTop:6 }}>ດັງໃນເຄື່ອງນີ້ ເມື່ອກົດຂາຍສຳເລັດ · Plays on this device when a sale is completed.</div>
              </div>
            );
          })()}

          {/* Cross-device new-sale alert */}
          {(() => {
            const on = stor.get("alertOn", true);
            const perm = (typeof Notification!=="undefined") ? Notification.permission : "unsupported";
            return (
              <div style={{ marginBottom:20 }}>
                <div style={{ fontSize:13,fontWeight:600,marginBottom:8 }}>📣 ແຈ້ງເຕືອນຂາຍ (ຈາກເຄື່ອງອື່ນ) / Sale alerts <span style={{ fontWeight:400,color:"var(--faint,#9ca3af)" }}>(from other devices)</span></div>
                <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
                  <button onClick={()=>{ const nv=!on; stor.set("alertOn",nv); setSoundTick(t=>t+1); if(nv&&typeof Notification!=="undefined"&&Notification.permission==="default"){Notification.requestPermission().then(()=>setSoundTick(t=>t+1));} }} style={{ flex:1,minWidth:120,padding:"12px 10px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:700,border:"none",background:on?"var(--ok,#16a34a)":"var(--line,#e5e7eb)",color:on?"#fff":"var(--ink2,#374151)" }}>{on?"📣 ເປີດ / On":"🔕 ປິດ / Off"}</button>
                  {on && perm!=="granted" && perm!=="unsupported" && (
                    <button onClick={()=>Notification.requestPermission().then(()=>setSoundTick(t=>t+1))} style={{ padding:"12px 14px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",fontSize:12,fontWeight:600,border:"1px solid #f59e0b",background:"#fffbeb",color:"#b45309" }}>🔔 ອະນຸຍາດແຈ້ງເຕືອນ / Allow notifications</button>
                  )}
                </div>
                <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginTop:6,lineHeight:1.5 }}>
                  ເມື່ອເຄື່ອງອື່ນຂາຍ ຈະແຈ້ງເຕືອນຢູ່ໜ້າຈໍ + ສຽງ. ຖ້າອະນຸຍາດແຈ້ງເຕືອນ ຈະເຫັນເຖິງແມ່ນເປີດແອັບຄ້າງໄວ້ໃນພື້ນຫຼັງ.<br/>
                  Alerts on screen + sound when another device makes a sale. {perm==="granted"?"✓ OS notifications allowed.":perm==="denied"?"OS notifications blocked in browser settings.":""}
                </div>
              </div>
            );
          })()}

          {/* Closed-app push notifications */}
          {(() => {
            const on = stor.get("pushOn", false);
            const supported = pushSupported();
            return (
              <div style={{ marginBottom:0 }}>
                <div style={{ fontSize:13,fontWeight:600,marginBottom:8 }}>📲 Push (ເຖິງແມ່ນປິດແອັບ) / Push when app is closed</div>
                {!supported ? (
                  <div style={{ fontSize:12,color:"#b45309",background:"#fffbeb",border:"1px solid #fde68a",borderRadius:"calc(8px * var(--r,1))",padding:"10px 12px" }}>
                    ⚠️ ເຄື່ອງນີ້ບໍ່ຮອງຮັບ Push. ສຳລັບ iPhone: ຕ້ອງ “Add to Home Screen” ກ່ອນ (iOS 16.4+).<br/>
                    Not supported here. On iPhone, first <b>Add to Home Screen</b> and open from there (iOS 16.4+).
                  </div>
                ) : (
                  <>
                    <button onClick={async()=>{
                      setPushMsg("… ກຳລັງຕັ້ງຄ່າ / setting up…");
                      if(on){ await disablePush(getDeviceId()); stor.set("pushOn",false); setPushMsg("ປິດແລ້ວ / Push turned off."); }
                      else { const r=await enablePush(getDeviceId(), deviceLabel()); if(r.ok){ stor.set("pushOn",true); setPushMsg("✓ ເປີດແລ້ວ! ເຄື່ອງນີ້ຈະໄດ້ຮັບ push ເມື່ອມີການຂາຍ / Enabled — this device will get a push on every sale."); } else { setPushMsg(r.error==="denied"?"❌ ຖືກປະຕິເສດ (ອະນຸຍາດແຈ້ງເຕືອນໃນ browser ກ່ອນ) / Notification permission denied.":"❌ ຕັ້ງຄ່າບໍ່ໄດ້: "+r.error); } }
                      setSoundTick(t=>t+1);
                    }} style={{ width:"100%",padding:"12px 10px",borderRadius:"calc(10px * var(--r,1))",cursor:"pointer",fontSize:13,fontWeight:700,border:"none",background:on?"var(--ok,#16a34a)":"var(--line,#e5e7eb)",color:on?"#fff":"var(--ink2,#374151)" }}>{on?"📲 ເປີດຢູ່ / Push ON (tap to turn off)":"📲 ເປີດ Push / Enable push on this device"}</button>
                    {pushMsg && <div style={{ fontSize:12,color:"var(--ink2,#374151)",marginTop:8,background:"var(--soft,#f3f4f6)",borderRadius:"calc(8px * var(--r,1))",padding:"8px 10px",lineHeight:1.5 }}>{pushMsg}</div>}
                  </>
                )}
                <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginTop:6,lineHeight:1.5 }}>ໄດ້ຮັບແຈ້ງເຕືອນເຖິງແມ່ນປິດແອັບ. ຕ້ອງເປີດຢູ່ແຕ່ລະເຄື່ອງ · Get notified even when the app is closed. Enable once per device.</div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

// ============================================================
// CASH MOVE MODAL — money leaving the till mid-shift
// ============================================================
// A spend needs a category so it lands in the right place in the P&L; a drop is
// only a movement between the till and the bank, so it asks for nothing extra.
function CashMoveModal({ kind, cashier, onSubmit, onCancel }) {
  const mi = moveInfo(kind);
  const [amount,setAmount] = useState("");
  const [what,setWhat] = useState("");
  const [cat,setCat] = useState("ingredients");
  const amt = Number(amount)||0;
  const ok = amt > 0 && what.trim().length > 0;
  const inp = { width:"100%",padding:"9px 11px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:14,boxSizing:"border-box" };

  const submit = () => {
    if (!ok) return;
    const now = new Date();
    const label = CASH_MOVES.find(m=>m.id===kind).en;
    onSubmit({
      id: genId(),
      name: what.trim(),
      nameLao: kind==="spend" ? (EXPENSE_CATS.variable.find(c=>c.id===cat)?.label || "") : mi.en,
      // A drop carries type "transfer", which every P&L total skips — it moved
      // money, it did not spend it.
      type: mi.type,
      category: kind==="spend" ? cat : "cash_drop",
      amount: amt,
      month: localDay(now).slice(0,7),
      date: localDay(now),
      supplier: cashier || null,
      paidFrom: "till",
      createdAt: now.toISOString(),
      deleted: false,
    });
  };

  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:16 }}>
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(16px * var(--r,1))",padding:24,maxWidth:400,width:"100%" }}>
        <div style={{ fontSize:19,fontWeight:700,marginBottom:4 }}>{mi.icon} {mi.lao} / {mi.en}</div>
        <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:16 }}>
          {kind==="spend"
            ? "ຫັກອອກຈາກເງິນສົດໃນກະ ແລະ ບັນທຶກເປັນລາຍຈ່າຍ · Reduces till cash and records an expense"
            : "ຫັກອອກຈາກເງິນສົດໃນກະ ແຕ່ບໍ່ແມ່ນລາຍຈ່າຍ · Reduces till cash, not a cost"}
        </div>

        <div style={{ marginBottom:12 }}>
          <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>ຈຳນວນ (₭)</div>
          <input type="number" inputMode="numeric" autoFocus value={amount} onChange={e=>setAmount(e.target.value)}
            placeholder="0" style={{ ...inp,fontSize:18,fontWeight:700 }} />
        </div>

        <div style={{ marginBottom:12 }}>
          <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>
            {kind==="spend" ? "ຊື້ຫຍັງ / ຈ່າຍໃຫ້ໃຜ" : "ໝາຍເຫດ (ເອົາໄປໃສ)"}
          </div>
          <input value={what} onChange={e=>setWhat(e.target.value)}
            placeholder={kind==="spend" ? "ນ້ຳກ້ອນ, ຄ່າລົດສົ່ງ..." : "ເອົາເຂົ້າທະນາຄານ BCEL"} style={inp} />
        </div>

        {kind==="spend" && (
          <div style={{ marginBottom:16 }}>
            <div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginBottom:4 }}>ໝວດ / Category</div>
            <select value={cat} onChange={e=>setCat(e.target.value)} style={inp}>
              {EXPENSE_CATS.variable.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
        )}

        <div style={{ display:"flex",gap:8 }}>
          <button onClick={onCancel} style={{ flex:1,padding:12,background:"var(--soft,#f3f4f6)",color:"var(--ink2,#374151)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:600,cursor:"pointer" }}>ຍົກເລີກ</button>
          <button onClick={submit} disabled={!ok}
            style={{ flex:2,padding:12,background:ok?mi.tint:"var(--line,#e5e7eb)",color:ok?"#fff":"var(--faint,#9ca3af)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:ok?"pointer":"default" }}>
            ✓ ບັນທຶກ {amt>0?formatKip(amt):""}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// SHIFT VIEW
// ============================================================
function ShiftView({ shifts, sales, expenses = [], cashier, currentShift, staleOpen = [], onCloseStale, onOpen, onClose, onAddMove, onDeleteMove, masked, seeOpen, onToggleNumbers }) {
  const [expanded,setExpanded]=useState(null);
  const [moveModal,setMoveModal]=useState(null);   // "spend" | "drop" while recording
  const todayStr=localDay(new Date());
  // Today's takings stay visible (the person on duty counts the till against
  // them); anything from an earlier day is hidden unless the owner PIN is given.
  // An open shift is hidden from cashiers too: they count the drawer before seeing
  // the total. Managers see it (seeOpen), by the owner's choice.
  const openMasked=masked&&!seeOpen;
  const KS=(sh,v)=> (sh.closedAt ? masked && localDay(sh.openedAt||0)!==todayStr : openMasked) ? MASK : formatKip(v);
  const KO=(v)=> openMasked ? MASK : formatKip(v);
  const [sortDir,setSortDir]=useState("desc");
  const [fCashier,setFCashier]=useState("all");
  const [fFrom,setFFrom]=useState("");
  const [fTo,setFTo]=useState("");
  const [hideEmpty,setHideEmpty]=useState(false);
  const orderNet = (o) => o.items.reduce((s,i)=>s+itemPrice(i)*i.qty,0) - (o.discount||0);

  // Cash that left the drawer this shift, and the same figure per shift for history.
  const openMoves=tillMovesFor(expenses,currentShift?.id);
  const openSpent=sumMoves(openMoves,"spend"), openDropped=sumMoves(openMoves,"drop");
  const movesFor=(id)=>tillMovesFor(expenses,id);

  // Everything that makes up the money in one shift: what each method took, which
  // bank each transfer landed in, what the delivery apps still owe, and what left
  // the drawer. Shared by the open-shift summary and the history rows so the two
  // can never disagree.
  const moneyFor=(sh)=>{
    const ss=sales.filter(s=>!s.voided&&s.payment!=="foc"&&s.shiftId===sh.id);
    const byPay=(id)=>ss.filter(s=>s.payment===id).reduce((a,s)=>a+orderNet(s),0);
    const tiles=PAYMENTS.filter(m=>!m.free).map(m=>({ ...m, amt:byPay(m.id) })).filter(t=>t.amt>0);
    const tfTotal=byPay("transfer");
    const banks=BANKS.map(b=>({ b, amt:ss.filter(s=>s.payment==="transfer"&&s.bank===b).reduce((a,s)=>a+orderNet(s),0) })).filter(x=>x.amt>0);
    // Transfers rung up before the bank picker existed carry no bank, so show the
    // remainder rather than leaving the sub-lines short of the ໂອນ total.
    const noBank=tfTotal-banks.reduce((a,x)=>a+x.amt,0);
    if (noBank>0&&banks.length>0) banks.push({ b:"ບໍ່ໄດ້ລະບຸ / not recorded", amt:noBank, unknown:true });
    const dl=PAYMENTS.filter(m=>m.fee).map(m=>{
      const rows=ss.filter(s=>s.payment===m.id);
      return { ...m, gross:rows.reduce((a,s)=>a+orderNet(s),0), payout:rows.reduce((a,s)=>a+orderPayout(s),0) };
    }).filter(x=>x.gross>0);
    const moves=movesFor(sh.id);
    const out=sumMoves(moves,"spend")+sumMoves(moves,"drop");
    const cashIn=PAYMENTS.filter(m=>m.toTill).reduce((a,m)=>a+byPay(m.id),0);
    const dv=dlvSums(ss);
    return {
      dv, ss, tiles, banks, dl, moves, out, cashIn,
      total: tiles.reduce((a,t)=>a+t.amt,0),
      // What the shop actually took in: everything except the delivery apps,
      // which have not paid yet. Kept apart from `total` so no screen has to
      // add or subtract to work out which of the two it means.
      received: tiles.filter(t=>!t.fee).reduce((a,t)=>a+t.amt,0),
      dlPayout: dl.reduce((a,x)=>a+x.payout,0),
      fee: dl.reduce((a,x)=>a+(x.gross-x.payout),0),
      expected: (sh.openingCash||0)+cashIn-out+dv.till,
    };
  };

  // The money lines shared by both places. `fmt` differs: the open shift always
  // shows real figures (the person on duty is counting against them), while
  // history hides anything from an earlier day behind the owner PIN.
  const moneyLines=(m,fmt,showDelivery,fmtCash=fmt)=>{
    // Split by whether the money is already in hand. A delivery bill is revenue,
    // but the shop is not holding it yet, so the two are subtotalled separately
    // rather than run together into one number.
    const now=m.tiles.filter(t=>!t.fee);
    const receivedNow=now.reduce((a,t)=>a+t.amt,0);
    const row=(t)=>(
      <div key={t.id}>
        <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3,color:t.tint }}>
          <span>{t.icon} {t.full}</span><span>{(t.toTill?fmtCash:fmt)(t.amt)}</span>
        </div>
        {t.bank&&m.banks.map(x=>(
          <div key={x.b} style={{ display:"flex",justifyContent:"space-between",marginBottom:3,paddingLeft:14,fontSize:11,color:x.unknown?"var(--faint,#9ca3af)":"var(--mute,#6b7280)",fontStyle:x.unknown?"italic":"normal" }}>
            <span>└ {x.b}</span><span>{fmt(x.amt)}</span>
          </div>
        ))}
      </div>
    );
    return (<>
      {now.map(row)}
      <div style={{ display:"flex",justifyContent:"space-between",marginTop:2,marginBottom:2,paddingTop:5,borderTop:"1px solid var(--line,#e5e7eb)",fontWeight:700 }}>
        <span>ລວມທີ່ໄດ້ຮັບແລ້ວ / Received</span><span style={{ color:"var(--ok,#16a34a)" }}>{fmtCash(receivedNow)}</span>
      </div>
      {/* Only on the review screens. The open shift keeps delivery in its own
          card so it is never mixed into the cashier's count. */}
      {showDelivery&&m.dl.length>0&&(
        <div style={{ marginTop:6,padding:"7px 9px",background:"#fdf2f8",borderRadius:6 }}>
          <div style={{ fontSize:11,fontWeight:700,color:"var(--pink,#db2777)",marginBottom:3 }}>🛵 ຍັງບໍ່ໄດ້ຮັບ / Not received yet</div>
          {m.dl.map(x=>(
            <div key={x.id} style={{ display:"flex",justifyContent:"space-between",marginBottom:2,fontSize:11,color:"var(--mute,#6b7280)" }}>
              <span>{x.icon} {x.full} <span style={{ color:"var(--faint,#9ca3af)" }}>({fmt(x.gross)} − ຄ່າຄອມ)</span></span>
              <span style={{ fontWeight:600,color:"var(--pink,#db2777)" }}>{fmt(x.payout)}</span>
            </div>
          ))}
          <div style={{ display:"flex",justifyContent:"space-between",borderTop:"1px solid #fbcfe8",paddingTop:3,fontWeight:700,color:"var(--pink,#db2777)" }}>
            <span>ລວມຈະໄດ້ຮັບ</span><span>{fmt(m.dlPayout)}</span>
          </div>
        </div>
      )}
      {showDelivery&&m.dl.length>0&&(
        <div style={{ display:"flex",justifyContent:"space-between",marginTop:6,paddingTop:5,borderTop:"1px dashed var(--line,#e5e7eb)",fontSize:11,color:"var(--mute,#6b7280)" }}>
          <span>ຂາຍລວມທັງໝົດ / All sales</span><span style={{ fontWeight:700 }}>{fmt(m.total)}</span>
        </div>
      )}
    </>);
  };

  const shiftCashiers=[...new Set(shifts.map(s=>s.cashier).filter(Boolean))].sort();
  const billsIn=(sh)=>sales.filter(s=>!s.voided&&s.payment!=="foc"&&s.shiftId===sh.id).length;
  // Sort by the actual open time. Shifts opened or closed on another device
  // arrive in sync order, which is why the list used to look shuffled.
  const visibleShifts=shifts.filter(sh=>{
    if(fCashier!=="all"&&sh.cashier!==fCashier)return false;
    const d=sh.openedAt?localDay(sh.openedAt):"";
    if(fFrom&&d<fFrom)return false;
    if(fTo&&d>fTo)return false;
    if(hideEmpty&&billsIn(sh)===0)return false;
    return true;
  }).sort((a,b)=>{
    const av=Date.parse(a.openedAt)||0, bv=Date.parse(b.openedAt)||0;
    return sortDir==="desc"?bv-av:av-bv;
  });
  return (
    <div style={{ padding:"20px 24px",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",background:"var(--page,#f0ece4)",minHeight:"100vh" }}>
      <h1 style={{ margin:"0 0 4px",fontSize:22,fontWeight:700 }}>🌗 ກະ / Shift</h1>
      <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:20 }}>ຄວບຄຸມ & ລາຍງານ</div>
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",padding:20,border:"1px solid var(--line,#e5e7eb)",marginBottom:20 }}>
        {currentShift?(
          <>
            <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:14 }}>
              <span style={{ fontSize:36 }}>🟢</span>
              <div><div style={{ fontSize:16,fontWeight:700,color:"var(--ok,#16a34a)" }}>ກະກຳລັງເປີດ</div><div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>{fmtDT(currentShift.openedAt)} · {currentShift.cashier}</div></div>
            </div>
            {(()=>{ const m=moneyFor(currentShift); return (
              <div style={{ background:"var(--panel,#f9f6f0)",padding:12,borderRadius:"calc(8px * var(--r,1))",marginBottom:14,fontSize:13 }}>
                <div style={{ fontSize:13,fontWeight:700,marginBottom:8 }}>💰 ສະຫຼຸບເງິນໃນກະ / Money this shift</div>
                <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3 }}><span>ເງິນເລີ່ມ</span><span>{formatKip(currentShift.openingCash)}</span></div>
                {moneyLines(m, formatKip, false, KO)}
                {/* One line only — the itemised list with its delete buttons is in
                    the cash-out box below, so repeating it here would just be noise. */}
                {m.out>0&&(
                  <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3,color:"var(--bad,#dc2626)" }}>
                    <span>− 💸 ເງິນອອກຈາກກະ</span><span>−{formatKip(m.out)}</span>
                  </div>
                )}
                <DeliveryLines d={m.dv} fmt={formatKip} />
                <div style={{ display:"flex",justifyContent:"space-between",borderTop:"1px solid var(--line,#e5e7eb)",paddingTop:6,marginTop:4,fontWeight:700 }}>
                  <span>💵 ເງິນສົດຄວນມີ / Cash in drawer</span><span style={{ color:"var(--ok,#16a34a)" }}>{KO(m.expected)}</span>
                </div>
                {openMasked&&<div style={{ fontSize:12,color:"var(--mute,#6b7280)",marginTop:4 }}>🔒 ຍອດເງິນສົດ ຈະເຫັນຫຼັງຈາກນັບເງິນຕອນປິດກະ</div>}
              </div>
            ); })()}

            {/* Cash out of the till. Recorded as it happens by whoever is on duty —
                otherwise the drawer is short at closing with nothing to explain it. */}
            <div style={{ border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(10px * var(--r,1))",padding:12,marginBottom:14 }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:openMoves.length?10:0 }}>
                <div style={{ fontSize:13,fontWeight:700 }}>💸 ເງິນອອກຈາກກະ / Cash out</div>
                <div style={{ display:"flex",gap:6 }}>
                  {CASH_MOVES.map(m=>(
                    <button key={m.id} onClick={()=>setMoveModal(m.id)} style={{ padding:"7px 11px",background:"var(--card,#fff)",color:m.tint,border:`1px solid ${m.tint}55`,borderRadius:"calc(8px * var(--r,1))",fontWeight:700,fontSize:12,cursor:"pointer" }}>
                      {m.icon} {m.lao}
                    </button>
                  ))}
                </div>
              </div>
              {openMoves.length>0&&(
                <div style={{ fontSize:12 }}>
                  {openMoves.map(mv=>{
                    const mi=moveInfo(moveKind(mv));
                    return (
                      <div key={mv.id} style={{ display:"flex",alignItems:"center",gap:8,padding:"5px 0",borderTop:"1px solid var(--soft,#f3f4f6)" }}>
                        <span>{mi.icon}</span>
                        <div style={{ flex:1,minWidth:0 }}>
                          <div style={{ fontWeight:600 }}>{mv.name||mi.lao}</div>
                          <div style={{ fontSize:11,color:"var(--faint,#9ca3af)" }}>{fmtTime(mv.createdAt||mv.date)} · {mv.nameLao||mi.en}</div>
                        </div>
                        <span style={{ fontWeight:700,color:mi.tint }}>−{formatKip(mv.amount)}</span>
                        <button onClick={()=>{ if(confirm(`ລຶບ "${mv.name}" ${formatKip(mv.amount)}?`)) onDeleteMove(mv.id); }}
                          title="ລຶບ / Remove" style={{ padding:"3px 6px",background:"#fee2e2",color:"var(--bad,#dc2626)",border:"none",borderRadius:"calc(5px * var(--r,1))",cursor:"pointer",fontSize:11 }}>🗑️</button>
                      </div>
                    );
                  })}
                  <div style={{ display:"flex",justifyContent:"space-between",borderTop:"1px solid var(--line,#e5e7eb)",paddingTop:6,marginTop:4,fontWeight:700 }}>
                    <span>ລວມອອກ</span><span style={{ color:"var(--bad,#dc2626)" }}>−{formatKip(openSpent+openDropped)}</span>
                  </div>
                </div>
              )}
            </div>

            <button onClick={onClose} style={{ width:"100%",padding:14,background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:16,cursor:"pointer" }}>🔒 ປິດກະ</button>

            {(()=>{ const m=moneyFor(currentShift); if(m.dl.length===0) return null; return (
              <div style={{ marginTop:14,border:"1px solid #fbcfe8",background:"#fdf2f8",borderRadius:"calc(10px * var(--r,1))",padding:12 }}>
                <div style={{ fontSize:13,fontWeight:700,color:"var(--pink,#db2777)",marginBottom:2 }}>🛵 ແອັບສົ່ງ / Delivery apps</div>
                <div style={{ fontSize:11,color:"var(--faint,#9ca3af)",marginBottom:8 }}>
                  ບໍ່ຢູ່ໃນເງິນກະ · ບໍ່ຕ້ອງນັບຕອນປິດກະ — ແອັບຈະໂອນໃຫ້ພາຍຫຼັງ
                  <br/>Not in the till. Nothing to count at closing — the app pays later.
                </div>
                {m.dl.map(x=>(
                  <div key={x.id} style={{ display:"flex",justifyContent:"space-between",marginBottom:3,fontSize:12 }}>
                    <span>{x.icon} {x.full} <span style={{ color:"var(--faint,#9ca3af)" }}>({formatKip(x.gross)} − ຄ່າຄອມ)</span></span>
                    <span style={{ fontWeight:600,color:"var(--pink,#db2777)" }}>{formatKip(x.payout)}</span>
                  </div>
                ))}
                <div style={{ display:"flex",justifyContent:"space-between",borderTop:"1px solid #fbcfe8",paddingTop:5,marginTop:2,fontWeight:700,color:"var(--pink,#db2777)",fontSize:13 }}>
                  <span>ລວມຈະໄດ້ຮັບ / Owed to shop</span><span>{formatKip(m.dlPayout)}</span>
                </div>
                <div style={{ display:"flex",justifyContent:"space-between",marginTop:8,paddingTop:6,borderTop:"1px dashed #fbcfe8",fontSize:12,color:"var(--mute,#6b7280)" }}>
                  <span>ຂາຍລວມທັງໝົດ (ລວມແອັບສົ່ງ) / All sales</span><span style={{ fontWeight:700 }}>{KO(m.total)}</span>
                </div>
                <div style={{ fontSize:10,color:"var(--faint,#9ca3af)",marginTop:5 }}>ເຂົ້າ 📒 ບັນຊີ ອັດຕະໂນມັດ / Flows into the monthly accounts automatically</div>
              </div>
            ); })()}
          </>
        ):(
          <div style={{ textAlign:"center",padding:20 }}>
            <div style={{ fontSize:56,marginBottom:10 }}>🌅</div>
            <div style={{ fontSize:18,fontWeight:700,marginBottom:4 }}>ກະຍັງບໍ່ໄດ້ເປີດ</div>
            <button onClick={onOpen} style={{ padding:"14px 32px",background:"var(--ok,#16a34a)",color:"#fff",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,fontSize:16,cursor:"pointer",marginTop:14 }}>🌅 ເປີດກະ</button>
          </div>
        )}
      </div>
      {moveModal&&(
        <CashMoveModal kind={moveModal} cashier={cashier}
          onCancel={()=>setMoveModal(null)}
          onSubmit={(row)=>{ onAddMove(row); setMoveModal(null); }} />
      )}
      {staleOpen.length > 0 && (
        <div style={{ background:"#fffbeb",border:"1px solid #fde68a",borderRadius:"calc(12px * var(--r,1))",padding:16,marginBottom:16 }}>
          <div style={{ fontSize:14,fontWeight:700,color:"#b45309",marginBottom:6 }}>
            ⚠️ ມີກະເກົ່າຍັງບໍ່ໄດ້ປິດ / {staleOpen.length} older shift{staleOpen.length>1?"s":""} left open
          </div>
          <div style={{ fontSize:12,color:"#92400e",marginBottom:12,lineHeight:1.6 }}>
            ບິນອາດຈະໄປລົງກະເກົ່າ ເຮັດໃຫ້ຍອດກະບໍ່ຖືກ — ປິດມັນເພື່ອໃຫ້ຍອດຖືກຕ້ອງ.<br/>
            Bills can land on an old shift and throw its totals out. Close it to tidy the records.
          </div>
          {staleOpen.map(sh=>{
            const n=sales.filter(x=>!x.voided&&x.shiftId===sh.id).length;
            return (
              <div key={sh.id} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",background:"var(--card,#fff)",borderRadius:"calc(8px * var(--r,1))",padding:"10px 12px",marginBottom:8 }}>
                <div style={{ fontSize:13 }}>
                  <b>{fmtDate(sh.openedAt)}</b> · {sh.cashier}
                  <div style={{ fontSize:11,color:"var(--faint,#9ca3af)" }}>{fmtTime(sh.openedAt)} · {n} ໃບ</div>
                </div>
                <button onClick={()=>onCloseStale&&onCloseStale(sh.id)} style={{ padding:"8px 14px",borderRadius:"calc(8px * var(--r,1))",border:"none",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",cursor:"pointer",fontSize:12,fontWeight:700,whiteSpace:"nowrap" }}>🔒 ປິດກະນີ້ / Close it</button>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ fontSize:15,fontWeight:700,marginBottom:12 }}>ປະຫວັດກະ</div>

      {/* Filters. The list is sorted by openedAt — the old code just reversed the
          array, which is sync-arrival order, so shifts closed on another device
          landed out of sequence. */}
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",padding:12,marginBottom:12,display:"flex",gap:8,flexWrap:"wrap",alignItems:"center" }}>
        <button onClick={()=>setSortDir(sortDir==="desc"?"asc":"desc")} style={{ padding:"8px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:12,fontWeight:700,whiteSpace:"nowrap" }}>
          {sortDir==="desc"?"🔽 ໃໝ່ສຸດກ່ອນ / Newest":"🔼 ເກົ່າສຸດກ່ອນ / Oldest"}
        </button>
        <select value={fCashier} onChange={e=>setFCashier(e.target.value)} style={{ padding:"8px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:12,background:"var(--card,#fff)",cursor:"pointer" }}>
          <option value="all">👥 ທຸກຄົນ / All staff</option>
          {shiftCashiers.map(c=><option key={c} value={c}>{c}</option>)}
        </select>
        <input type="date" value={fFrom} onChange={e=>setFFrom(e.target.value)} title="ແຕ່ວັນທີ / From" style={{ padding:"7px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:12 }} />
        <span style={{ color:"var(--faint,#9ca3af)",fontSize:12 }}>→</span>
        <input type="date" value={fTo} onChange={e=>setFTo(e.target.value)} title="ຫາວັນທີ / To" style={{ padding:"7px 10px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",fontSize:12 }} />
        <label style={{ display:"flex",alignItems:"center",gap:6,fontSize:12,cursor:"pointer",whiteSpace:"nowrap" }}>
          <input type="checkbox" checked={hideEmpty} onChange={e=>setHideEmpty(e.target.checked)} /> ເຊື່ອງກະທີ່ບໍ່ມີບິນ / Hide empty
        </label>
        {(fCashier!=="all"||fFrom||fTo||hideEmpty)&&(
          <button onClick={()=>{setFCashier("all");setFFrom("");setFTo("");setHideEmpty(false);}} style={{ padding:"8px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid #fecaca",background:"#fef2f2",color:"var(--bad,#dc2626)",cursor:"pointer",fontSize:12,fontWeight:600 }}>✕ ລ້າງ / Clear</button>
        )}
        <div style={{ marginLeft:"auto",display:"flex",alignItems:"center",gap:8 }}>
          <EyeToggle masked={masked} onToggle={onToggleNumbers} />
          <span style={{ fontSize:12,color:"var(--mute,#6b7280)",whiteSpace:"nowrap" }}>{visibleShifts.length} / {shifts.length} ກະ</span>
        </div>
      </div>

      {visibleShifts.length===0&&<div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",padding:24,textAlign:"center",color:"var(--faint,#9ca3af)",fontSize:13 }}>ບໍ່ພົບກະຕາມເງື່ອນໄຂ / No shifts match these filters</div>}

      {visibleShifts.map(sh=>{
        const m=moneyFor(sh);
        const { ss, tiles, total, dlPayout, received } = m;
        const open=!sh.closedAt;
        const shMoves=m.moves, shOut=m.out;
        return(
          <div key={sh.id} style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",marginBottom:8,overflow:"hidden" }}>
            <div onClick={()=>setExpanded(expanded===sh.id?null:sh.id)} style={{ padding:"12px 16px",cursor:"pointer",display:"flex",alignItems:"center",gap:10 }}>
              <span style={{ fontSize:22 }}>{open?"🟢":"🔒"}</span>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:14,fontWeight:700 }}>{fmtDate(sh.openedAt)} · {sh.cashier}{open&&<span style={{ marginLeft:8,fontSize:10,background:"#dcfce7",color:"var(--ok,#16a34a)",padding:"2px 6px",borderRadius:3 }}>ເປີດ</span>}</div>
                <div style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>{fmtTime(sh.openedAt)}{sh.closedAt&&` → ${fmtTime(sh.closedAt)}`} · {ss.length} ໃບ</div>
              </div>
              <div style={{ textAlign:"right" }}>
                {/* Two figures, each labelled. A single blended total invited the
                    question of whether the delivery money was already inside it. */}
                <div style={{ fontSize:15,fontWeight:700,color:"var(--price,#7c3aed)" }}>{KS(sh,dlPayout>0?received:total)}</div>
                {dlPayout>0&&<div style={{ fontSize:10,color:"var(--faint,#9ca3af)",marginTop:-1 }}>ໄດ້ຮັບແລ້ວ</div>}
                {dlPayout>0&&<div style={{ fontSize:12,fontWeight:700,color:"var(--pink,#db2777)",marginTop:3 }}>🛵 {KS(sh,dlPayout)}</div>}
                {dlPayout>0&&<div style={{ fontSize:10,color:"var(--faint,#9ca3af)",marginTop:-1 }}>ພາຍຫຼັງ</div>}
                {sh.variance!=null&&sh.variance!==0&&<div style={{ fontSize:11,marginTop:2,color:sh.variance>0?"var(--ok,#16a34a)":"var(--bad,#dc2626)" }}>{sh.variance>0?"+":""}{KS(sh,sh.variance)}</div>}
              </div>
              <span style={{ color:"var(--faint,#9ca3af)" }}>{expanded===sh.id?"▲":"▼"}</span>
            </div>
            {expanded===sh.id&&(
              <div style={{ padding:"14px 16px",borderTop:"1px solid var(--soft,#f3f4f6)",background:"var(--panel,#f9f6f0)" }}>
                <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:10 }}>
                  {[...tiles.map(t=>[`${t.icon} ${t.lao}`,t.amt,t.tint]),["🧾",ss.length,"#374151"]].map(([l,v,c])=>(
                    <div key={l} style={{ background:"var(--card,#fff)",padding:8,borderRadius:"calc(7px * var(--r,1))",textAlign:"center" }}>
                      <div style={{ fontSize:11,color:"var(--mute,#6b7280)" }}>{l}</div>
                      <div style={{ fontWeight:700,color:c,fontSize:12 }}>{typeof v==="number"&&l!=="🧾"?KS(sh,v):v}</div>
                    </div>
                  ))}
                </div>
                <div style={{ background:"var(--card,#fff)",padding:10,borderRadius:"calc(7px * var(--r,1))",fontSize:12 }}>
                  {moneyLines(m, (v)=>KS(sh,v), true)}
                  <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3,borderTop:"1px solid var(--soft,#f3f4f6)",paddingTop:5 }}><span>ເງິນເລີ່ມ</span><span>{KS(sh,sh.openingCash)}</span></div>
                  {shOut>0&&(<>
                    {shMoves.map(mv=>{
                      const mi=moveInfo(moveKind(mv));
                      return (
                        <div key={mv.id} style={{ display:"flex",justifyContent:"space-between",marginBottom:2,fontSize:11,color:"var(--faint,#9ca3af)" }}>
                          <span>{mi.icon} {mv.name||mi.lao}</span><span>−{KS(sh,mv.amount)}</span>
                        </div>
                      );
                    })}
                    <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3,color:"var(--bad,#dc2626)" }}><span>ລວມເງິນອອກ</span><span>−{KS(sh,shOut)}</span></div>
                  </>)}
                  <DeliveryLines d={m.dv} fmt={(v)=>KS(sh,v)} />
                  {sh.closedAt&&<>
                    <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3 }}><span>ຄາດວ່າ</span><span>{KS(sh,sh.expectedCash||0)}</span></div>
                    <div style={{ display:"flex",justifyContent:"space-between",marginBottom:3 }}><span>{leftAtClose(sh)!=null?LEFT_MARK:"ນັບໄດ້"}</span><span style={{ fontWeight:700 }}>{KS(sh,sh.closingCash)}</span></div>
                    <div style={{ display:"flex",justifyContent:"space-between",borderTop:"1px dashed var(--line,#e5e7eb)",paddingTop:4,fontWeight:700 }}><span>ສ່ວນຕ່າງ</span><span style={{ color:sh.variance>=0?"var(--ok,#16a34a)":"var(--bad,#dc2626)" }}>{sh.variance>=0?"+":""}{KS(sh,sh.variance)}</span></div>
                  </>}
                  {sh.notes&&<div style={{ marginTop:6,fontSize:11,color:"var(--mute,#6b7280)",fontStyle:"italic" }}>📝 {sh.notes}</div>}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ============================================================
// MAIN APP
// ============================================================
// ============================================================
// REPORT
// ============================================================
// Print/Save a report as a full A4-ish page. Uses the same screen-swap approach as
// receipts (hide the app, show only the report, print, restore) so it works on Mac
// and Android alike.
function printReport(innerHtml) {
  document.getElementById("ppb-print-style")?.remove();
  document.getElementById("ppb-print-root")?.remove();
  const style = document.createElement("style");
  style.id = "ppb-print-style";
  style.textContent = `
  @page{margin:12mm;}
  #ppb-print-root{font-family:'Noto Sans Lao','Segoe UI',Arial,sans-serif;color:#111;background:#fff;max-width:820px;margin:0 auto;padding:8px;}
  #ppb-print-root h1{font-size:22px;margin:0 0 2px;}
  #ppb-print-root .sub{color:#555;font-size:13px;margin-bottom:14px;}
  #ppb-print-root .cards{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;}
  #ppb-print-root .card{border:1px solid #ccc;border-radius:8px;padding:8px 12px;min-width:150px;}
  #ppb-print-root .card .k{font-size:11px;color:#666;}
  #ppb-print-root .card .v{font-size:18px;font-weight:700;}
  #ppb-print-root table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;}
  #ppb-print-root th,#ppb-print-root td{border:1px solid #ccc;padding:6px 8px;text-align:left;}
  #ppb-print-root th{background:#f3f4f6;}
  #ppb-print-root .num{text-align:right;white-space:nowrap;}`;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.id = "ppb-print-root";
  root.innerHTML = innerHtml;
  document.body.appendChild(root);
  const hidden = [];
  Array.from(document.body.children).forEach(el => { if (el.id === "ppb-print-root") return; hidden.push([el, el.style.display]); el.style.display = "none"; });
  let restored = false, t0 = 0;
  const restore = () => { if (restored) return; restored = true; hidden.forEach(([el, d]) => { el.style.display = d; }); document.getElementById("ppb-print-style")?.remove(); document.getElementById("ppb-print-root")?.remove(); window.removeEventListener("afterprint", onEnd); window.removeEventListener("focus", onEnd); };
  const onEnd = () => { if (t0 && Date.now() - t0 > 1200) setTimeout(restore, 300); };
  window.addEventListener("afterprint", onEnd); window.addEventListener("focus", onEnd);
  addPrintExit(root, restore);
  setTimeout(() => { if (restored) return; t0 = Date.now(); try { window.print(); } catch (e) { restore(); return; } setTimeout(restore, 180000); }, 200);
}

function ReportView({ sales, masked, onToggleNumbers }) {
  const K = (v) => maskKip(masked, v);
  const [period, setPeriod] = useState("month");
  const [anchor, setAnchor] = useState(() => new Date());
  const orderNet = (o) => o.items.reduce((s,i)=>s+itemPrice(i)*i.qty,0) - (o.discount||0);

  const a = new Date(anchor);
  let start, end, label;
  const canNav = period !== "all";
  if (period==="day") {
    start=new Date(a); start.setHours(0,0,0,0); end=new Date(a); end.setHours(23,59,59,999);
    label=a.toLocaleDateString("en-GB",{weekday:"short",day:"2-digit",month:"short",year:"numeric"});
  } else if (period==="week") {
    const dow=(a.getDay()+6)%7; start=new Date(a); start.setDate(a.getDate()-dow); start.setHours(0,0,0,0);
    end=new Date(start); end.setDate(start.getDate()+6); end.setHours(23,59,59,999);
    label=`${start.toLocaleDateString("en-GB",{day:"2-digit",month:"short"})} – ${end.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}`;
  } else if (period==="month") {
    start=new Date(a.getFullYear(),a.getMonth(),1); end=new Date(a.getFullYear(),a.getMonth()+1,0,23,59,59,999);
    label=a.toLocaleDateString("en-GB",{month:"long",year:"numeric"});
  } else if (period==="year") {
    start=new Date(a.getFullYear(),0,1); end=new Date(a.getFullYear(),11,31,23,59,59,999); label=String(a.getFullYear());
  } else { start=new Date(0); end=new Date(8640000000000000); label="ທັງໝົດ / All time"; }

  const move=(dir)=>{ const d=new Date(anchor);
    if(period==="day")d.setDate(d.getDate()+dir);
    else if(period==="week")d.setDate(d.getDate()+7*dir);
    else if(period==="month")d.setMonth(d.getMonth()+dir);
    else if(period==="year")d.setFullYear(d.getFullYear()+dir);
    setAnchor(d);
  };

  const per=sales.filter(s=>{ if(s.deleted)return false; const d=new Date(s.date);return d>=start&&d<=end;});
  const valid=per.filter(s=>!s.voided&&s.payment!=="foc");
  const revenue=valid.reduce((s,o)=>s+orderNet(o),0);
  const bills=valid.length;
  const itemsSold=valid.reduce((s,o)=>s+o.items.reduce((x,i)=>x+i.qty,0),0);
  const avg=bills?revenue/bills:0;
  const discount=valid.reduce((s,o)=>s+(o.discount||0),0);
  const pay=(p)=>valid.filter(o=>o.payment===p).reduce((s,o)=>s+orderNet(o),0);
  const cash=pay("cash"),qr=pay("qr"),transfer=pay("transfer");
  // Commission the delivery platforms keep out of the revenue figure above it.
  const dlFee=valid.filter(o=>payInfo(o.payment).fee).reduce((s,o)=>s+orderFee(o),0);
  const voids=per.filter(s=>s.voided).length;
  const foc=per.filter(s=>s.payment==="foc").length;
  const im={};
  valid.forEach(o=>o.items.forEach(it=>{const k=it.name;if(!im[k])im[k]={name:it.name,nameLao:it.nameLao,emoji:it.emoji,qty:0,rev:0};im[k].qty+=it.qty;im[k].rev+=itemPrice(it)*it.qty;}));
  const items=Object.values(im).sort((x,y)=>y.rev-x.rev);

  const PERIODS=[["all","ທັງໝົດ / All"],["year","ປີ / Year"],["month","ເດືອນ / Month"],["week","ອາທິດ / Week"],["day","ວັນ / Day"]];
  const esc=(s)=>String(s||"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));

  const doPrint=()=>{
    const rows=items.map(it=>`<tr><td>${esc(it.name)}${it.nameLao?` <small style="color:#777">${esc(it.nameLao)}</small>`:""}</td><td class="num">${it.qty}</td><td class="num">${K(it.rev)}</td><td class="num">${revenue?((it.rev/revenue)*100).toFixed(1):0}%</td></tr>`).join("");
    const html=`<h1>ລາຍງານການຂາຍ / Sales Report</h1>
    <div class="sub">${esc(label)} &nbsp;·&nbsp; ພິມ ${new Date().toLocaleString("en-GB")}</div>
    <div class="cards">
      <div class="card"><div class="k">ລາຍຮັບ / Revenue</div><div class="v">${K(revenue)}</div></div>
      <div class="card"><div class="k">ໃບບິນ / Bills</div><div class="v">${bills}</div></div>
      <div class="card"><div class="k">ສິນຄ້າຂາຍ / Items sold</div><div class="v">${itemsSold}</div></div>
      <div class="card"><div class="k">ສະເລ່ຍ/ໃບ / Avg per bill</div><div class="v">${K(avg)}</div></div>
    </div>
    <table><thead><tr><th>ການຈ່າຍ / Payment</th><th class="num">ຈຳນວນ / Amount</th></tr></thead><tbody>
      <tr><td>ເງິນສົດ / Cash</td><td class="num">${K(cash)}</td></tr>
      <tr><td>QR</td><td class="num">${K(qr)}</td></tr>
      <tr><td>ໂອນ / Transfer</td><td class="num">${K(transfer)}</td></tr>
      <tr><td>ສ່ວນຫຼຸດ / Discount</td><td class="num">-${K(discount)}</td></tr>
      <tr><td>ຍົກເລີກ / Voids · ຟຣີ / FOC</td><td class="num">${voids} · ${foc}</td></tr>
    </tbody></table>
    <table><thead><tr><th>ສິນຄ້າ / Item</th><th class="num">ຈຳນວນ / Qty</th><th class="num">ລາຍຮັບ / Revenue</th><th class="num">%</th></tr></thead>
    <tbody>${rows||`<tr><td colspan="4">ບໍ່ມີຂໍ້ມູນ / No data</td></tr>`}</tbody>
    <tfoot><tr><th>ລວມ / Total</th><th class="num">${itemsSold}</th><th class="num">${K(revenue)}</th><th class="num">100%</th></tr></tfoot></table>`;
    setTimeout(()=>printReport(html),50);
  };

  const Card=({k,v,c})=>(<div style={{ background:"var(--card,#fff)",border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(12px * var(--r,1))",padding:"12px 14px",flex:"1 1 140px",minWidth:140 }}><div style={{ fontSize:11,color:"var(--mute,#6b7280)" }}>{k}</div><div style={{ fontSize:20,fontWeight:700,color:c||"#111827" }}>{v}</div></div>);

  return (
    <div style={{ padding:"20px 24px",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",background:"var(--page,#f0ece4)",minHeight:"100vh" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10,marginBottom:14 }}>
        <div><h1 style={{ margin:0,fontSize:22,fontWeight:700 }}>📈 ລາຍງານ / Report</h1><div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>ສະຫຼຸບການຂາຍ ແລະ ສິນຄ້າຂາຍດີ</div></div>
        <div style={{ display:"flex",gap:8,alignItems:"center",flexWrap:"wrap" }}>
          <EyeToggle masked={masked} onToggle={onToggleNumbers} />
          <button onClick={doPrint} style={{ padding:"10px 18px",background:"var(--bar,#1a1a2e)",color:"var(--gold,#f4d03f)",border:"none",borderRadius:"calc(10px * var(--r,1))",fontWeight:700,cursor:"pointer",fontSize:14 }}>🖨️ ພິມ / ບັນທຶກ PDF</button>
        </div>
      </div>

      {/* Period selector */}
      <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginBottom:10 }}>
        {PERIODS.map(([v,l])=>(
          <button key={v} onClick={()=>setPeriod(v)} style={{ padding:"7px 14px",borderRadius:"calc(20px * var(--r,1))",border:"none",cursor:"pointer",fontSize:13,fontWeight:period===v?700:500,background:period===v?"var(--bar,#1a1a2e)":"var(--card,#fff)",color:period===v?"var(--gold,#f4d03f)":"var(--ink2,#374151)" }}>{l}</button>
        ))}
      </div>
      <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:18 }}>
        {canNav&&<button onClick={()=>move(-1)} style={{ width:36,height:36,borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:16 }}>‹</button>}
        <div style={{ fontSize:15,fontWeight:700,color:"var(--ink,#1a1a2e)" }}>{label}</div>
        {canNav&&<button onClick={()=>move(1)} style={{ width:36,height:36,borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:16 }}>›</button>}
        {canNav&&<button onClick={()=>setAnchor(new Date())} style={{ padding:"7px 12px",borderRadius:"calc(8px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",background:"var(--card,#fff)",cursor:"pointer",fontSize:12,color:"var(--mute,#6b7280)" }}>ມື້ນີ້ / Now</button>}
      </div>

      {/* Summary cards */}
      <div style={{ display:"flex",flexWrap:"wrap",gap:10,marginBottom:16 }}>
        <Card k="ລາຍຮັບ / Revenue" v={K(revenue)} c="#16a34a" />
        <Card k="ໃບບິນ / Bills" v={bills} />
        <Card k="ສິນຄ້າຂາຍ / Items sold" v={itemsSold} />
        <Card k="ສະເລ່ຍ/ໃບ / Avg per bill" v={K(avg)} />
      </div>

      {/* Payment + extras */}
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",padding:16,marginBottom:16 }}>
        <div style={{ fontSize:14,fontWeight:700,marginBottom:10 }}>💳 ຕາມການຈ່າຍ / By payment</div>
        {PAYMENTS.filter(m=>!m.free).map(m=>[`${m.icon} ${m.full}`,pay(m.id)]).filter(([,v])=>v>0).map(([l,v])=>(
          <div key={l} style={{ display:"flex",justifyContent:"space-between",padding:"6px 0",borderBottom:"1px solid var(--soft,#f3f4f6)",fontSize:14 }}>
            <span>{l}</span><span style={{ fontWeight:700 }}>{K(v)}{revenue>0&&<span style={{ color:"var(--faint,#9ca3af)",fontWeight:400,fontSize:12,marginLeft:6 }}>{((v/revenue)*100).toFixed(0)}%</span>}</span>
          </div>
        ))}
        <div style={{ display:"flex",justifyContent:"space-between",padding:"6px 0",fontSize:13,color:"var(--mute,#6b7280)",marginTop:4 }}>
          <span>ສ່ວນຫຼຸດ / Discount: <b style={{ color:"var(--bad,#dc2626)" }}>-{K(discount)}</b></span>
          <span>ຍົກເລີກ / Void: <b>{voids}</b> · FOC: <b>{foc}</b></span>
        </div>
        {dlFee>0&&(
          <div style={{ display:"flex",justifyContent:"space-between",padding:"6px 0",fontSize:13,borderTop:"1px solid var(--soft,#f3f4f6)",marginTop:4 }}>
            <span style={{ color:"var(--mute,#6b7280)" }}>🛵 ຫັກຄ່າຄອມແອັບສົ່ງ · ຮ້ານໄດ້ຮັບ</span>
            <span style={{ fontWeight:700,color:"var(--pink,#db2777)" }}>{K(revenue-dlFee)}</span>
          </div>
        )}
      </div>

      {/* Items sold */}
      <div style={{ background:"var(--card,#fff)",borderRadius:"calc(12px * var(--r,1))",border:"1px solid var(--line,#e5e7eb)",padding:16 }}>
        <div style={{ fontSize:14,fontWeight:700,marginBottom:10 }}>🍞 ສິນຄ້າຂາຍ / Items sold ({items.length})</div>
        {items.length===0?<div style={{ color:"var(--faint,#9ca3af)",textAlign:"center",padding:20,fontSize:13 }}>ບໍ່ມີຂໍ້ມູນ / No data</div>:(
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
              <thead><tr style={{ color:"var(--mute,#6b7280)",textAlign:"left" }}>
                <th style={{ padding:"6px 8px" }}>#</th><th style={{ padding:"6px 8px" }}>ສິນຄ້າ / Item</th>
                <th style={{ padding:"6px 8px",textAlign:"right" }}>ຈຳນວນ / Qty</th>
                <th style={{ padding:"6px 8px",textAlign:"right" }}>ລາຍຮັບ / Revenue</th>
                <th style={{ padding:"6px 8px",textAlign:"right" }}>%</th>
              </tr></thead>
              <tbody>
                {items.map((it,i)=>(
                  <tr key={it.name} style={{ borderTop:"1px solid var(--soft,#f3f4f6)" }}>
                    <td style={{ padding:"6px 8px",color:"var(--faint,#9ca3af)" }}>{i+1}</td>
                    <td style={{ padding:"6px 8px" }}>{it.emoji} {it.name} <span style={{ color:"var(--faint,#9ca3af)" }}>{it.nameLao}</span></td>
                    <td style={{ padding:"6px 8px",textAlign:"right",fontWeight:700 }}>{it.qty}</td>
                    <td style={{ padding:"6px 8px",textAlign:"right",fontWeight:700,color:"var(--price,#7c3aed)" }}>{K(it.rev)}</td>
                    <td style={{ padding:"6px 8px",textAlign:"right",color:"var(--mute,#6b7280)" }}>{revenue?((it.rev/revenue)*100).toFixed(1):0}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr style={{ borderTop:"2px solid var(--bar,#1a1a2e)",fontWeight:700 }}>
                <td></td><td style={{ padding:"8px" }}>ລວມ / Total</td>
                <td style={{ padding:"8px",textAlign:"right" }}>{itemsSold}</td>
                <td style={{ padding:"8px",textAlign:"right" }}>{K(revenue)}</td><td style={{ padding:"8px",textAlign:"right" }}>100%</td>
              </tr></tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const NAV=[
  {id:"pos",label:"POS",icon:"🏪",roles:["cashier","manager","owner"]},
  {id:"shift",label:"ກະ",icon:"🌗",roles:["cashier","manager","owner"]},
  {id:"dashboard",label:"Dashboard",icon:"📊",roles:["manager","owner"]},
  {id:"report",label:"ລາຍງານ",icon:"📈",roles:["manager","owner"]},
  {id:"history",label:"ປະຫວັດ",icon:"🧾",roles:["cashier","manager","owner"]},
  {id:"staff",label:"ພະນັກງານ",icon:"👥",roles:["manager","owner"]},
  {id:"production",label:"ຜະລິດ",icon:"🍞",roles:["cashier","manager","owner"]},
  {id:"recipe",label:"ຕົ້ນທຶນ",icon:"🧮",roles:["owner"]},
  {id:"accounting",label:"ບັນຊີ",icon:"📒",roles:["manager","owner"]},
  {id:"admin",label:"ຈັດການ",icon:"⚙️",roles:["manager","owner"]},
];
const ROLES={ cashier:{label:"ພະນັກງານ",en:"Cashier"}, manager:{label:"ຜູ້ຈັດການ",en:"Manager"}, owner:{label:"ເຈົ້າຂອງ",en:"Owner"} };

// ============================================================
// PERSONAL LOGINS
// PINs are checked by the database, which keeps only scrambled copies. Nothing in
// this file or in `settings` can reveal or change one.
// ============================================================
const LOGIN_WHY = {
  wrong:"PIN ບໍ່ຖືກຕ້ອງ", none:"ຊື່ນີ້ຍັງໃຊ້ບໍ່ໄດ້ — ແຈ້ງເຈົ້າຂອງ", format:"PIN ຕ້ອງເປັນເລກ 4–8 ຕົວ",
  owner_short:"PIN ເຈົ້າຂອງຕ້ອງມີ 6 ຕົວຂຶ້ນໄປ", easy:"PIN ນີ້ເດົາງ່າຍເກີນໄປ ລອງເລກອື່ນ", same:"ຕ້ອງເປັນ PIN ໃໝ່ ບໍ່ຊ້ຳອັນເກົ່າ",
  closed:"ໝົດເວລາຕັ້ງລະຫັດເຈົ້າຂອງ", name:"ກວດຊື່ອີກຄັ້ງ", last_owner:"ຕ້ອງມີເຈົ້າຂອງຢ່າງໜ້ອຍ 1 ຄົນ", not_owner:"ສະເພາະເຈົ້າຂອງ",
  must_change:"ເຂົ້າລະບົບ ແລະ ປ່ຽນ PIN ກ່ອນ", nobody:"ຕັ້ງ PIN ໃຫ້ພະນັກງານຢ່າງໜ້ອຍ 1 ຄົນກ່ອນ", differ:"PIN ສອງຄັ້ງບໍ່ຄືກັນ",
  offline:"ບໍ່ມີອິນເຕີເນັດ ລອງໃໝ່", offline_new:"ບໍ່ມີອິນເຕີເນັດ — ຊື່ນີ້ຍັງບໍ່ເຄີຍເຂົ້າໃນເຄື່ອງນີ້", server:"ລະບົບຂັດຂ້ອງ ລອງໃໝ່",
};
const whyText = (x) => x.why === "locked" ? `ໃສ່ຜິດຫຼາຍເທື່ອ — ລໍຖ້າ ${Math.max(1,Math.ceil((x.wait||60)/60))} ນາທີ` : LOGIN_WHY[x.why] || LOGIN_WHY.server;

async function posRpc(fn, args) {
  if (!supabase) return { ok:false, why:"offline" };
  try {
    const late = new Promise(res => setTimeout(() => res({ error:{} }), 10000));
    const { data, error } = await Promise.race([supabase.rpc(fn, args || {}), late]);
    if (error) return { ok:false, why: error.code ? "server" : "offline" };
    return data;
  } catch { return { ok:false, why:"offline" }; }
}

// So selling can go on without internet, a device remembers a scrambled copy of the
// PIN of people who already logged in on it. It is never used while online.
const scramble = async (pin, salt) => {
  const e = new TextEncoder(), k = await crypto.subtle.importKey("raw", e.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const b = await crypto.subtle.deriveBits({ name:"PBKDF2", hash:"SHA-256", salt:e.encode(salt), iterations:200000 }, k, 256);
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2,"0")).join("");
};
const rememberPin = async (who, pin) => {
  posRpc("pos_order_key", { p_id:who.id, p_pin:pin }).then(x => { if (x?.ok) keepOrderKey(who.id, x.key); });   // the same PIN opens the customer orders
  try {
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2,"0")).join("");
  const hash = await scramble(pin, salt);
  stor.set("offlinePins", { ...stor.get("offlinePins", {}), [who.id]:{ salt, hash, name:who.name, role:who.role } });
} catch { /* offline login is a convenience only */ } };
const offlineLogin = async (id, pin) => { try {
  const all = stor.get("offlinePins", {}), c = all[id];
  if (!c) return { ok:false, why:"offline_new" };
  if (c.until > Date.now()) return { ok:false, why:"locked", wait:(c.until-Date.now())/1000 };
  if (await scramble(pin, c.salt) === c.hash) { stor.set("offlinePins", { ...all, [id]:{ ...c, fails:0, until:0 } }); return { ok:true, id, name:c.name, role:c.role }; }
  const fails = (c.fails||0) + 1, until = fails % 5 === 0 ? Date.now() + 300000 : 0;
  stor.set("offlinePins", { ...all, [id]:{ ...c, fails, until } });
  return until ? { ok:false, why:"locked", wait:300 } : { ok:false, why:"wrong" };
} catch { return { ok:false, why:"offline" }; } };
const loginPerson = async (id, pin, keep = true) => {
  const x = await posRpc("pos_login", { p_id:id, p_pin:pin });
  if (x.why === "offline") return offlineLogin(id, pin);
  if (keep && x.ok && !x.must_change) rememberPin(x, pin);
  return x;
};

// Own keypad: no phone keyboard, no password-saving pop-ups. Also takes typed digits.
function PinPad({ title, sub, error, busy, onDone, onBack }) {
  const [pin, setPin] = useState("");
  useEffect(() => { setPin(""); }, [title, error]);
  const add = (d) => setPin(p => p.length < 8 ? p + d : p);
  const ok = pin.length >= 4 && !busy;
  const go = () => { if (ok) onDone(pin); };
  useEffect(() => {
    const f = (e) => { if (e.target?.tagName === "INPUT") return; if (/^[0-9]$/.test(e.key)) add(e.key); else if (e.key === "Backspace") setPin(p => p.slice(0,-1)); else if (e.key === "Enter") { e.preventDefault(); go(); } };
    window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f);
  });
  const key = (x, on, st) => <button key={x} aria-label={x} onClick={on} disabled={busy} style={{ height:58,borderRadius:"calc(12px * var(--r,1))",border:"none",background:"rgba(255,255,255,0.12)",color:"#fff",fontSize:24,fontWeight:700,cursor:"pointer",fontFamily:"inherit",...st }}>{x}</button>;
  return (
    <div>
      <div style={{ fontSize:18,fontWeight:700,color:"#fff",textAlign:"center" }}>{title}</div>
      {sub && <div style={{ fontSize:13,color:"#d1d5db",textAlign:"center",marginTop:4 }}>{sub}</div>}
      <div aria-label="pin" style={{ display:"flex",justifyContent:"center",gap:10,height:16,margin:"16px 0 10px" }}>
        {Array.from({ length:Math.max(4,pin.length) }, (_,i) => <span key={i} style={{ width:14,height:14,borderRadius:"50%",background:i<pin.length?"var(--hi,#f4d03f)":"rgba(255,255,255,0.22)" }} />)}
      </div>
      <div role="status" style={{ minHeight:20,fontSize:14,fontWeight:600,color:"#fca5a5",textAlign:"center",marginBottom:8 }}>{busy ? <span style={{ color:"#d1d5db" }}>ກຳລັງກວດ...</span> : error && !pin ? error : ""}</div>
      <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8 }}>
        {["1","2","3","4","5","6","7","8","9"].map(d => key(d, () => add(d)))}
        {key("⌫", () => setPin(p => p.slice(0,-1)))}
        {key("0", () => add("0"))}
        {key("✓", go, { background:ok?"var(--hi,#f4d03f)":"rgba(255,255,255,0.06)",color:ok?"var(--ink,#1a1a2e)":"var(--mute,#6b7280)" })}
      </div>
      {onBack && <button onClick={onBack} disabled={busy} style={{ width:"100%",marginTop:12,padding:12,background:"none",border:"none",color:"#d1d5db",fontSize:14,cursor:"pointer",fontFamily:"inherit" }}>← ກັບໄປ</button>}
    </div>
  );
}

const ROLE_TINT = { cashier:"#86efac", manager:"#93c5fd", owner:"#f4d03f" };
function LoginPanel({ info, me, refresh, onLogin, onCancel, onLogout }) {
  const [who, setWho] = useState(null);
  const [step, setStep] = useState("pick");  // pick → pin → new1 → new2, or claim → new1 → new2
  const [old, setOld] = useState("");
  const [first, setFirst] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { refresh(); }, []);
  const people = info?.people?.filter(x => x.ready) || [];
  const reset = () => { setWho(null); setStep("pick"); setErr(""); setOld(""); setFirst(""); };
  const fail = (x) => setErr(whyText(x));
  const claiming = who === "claim";
  const run = async (f) => { if (busy) return; setBusy(true); setErr(""); try { await f(); } finally { setBusy(false); } };
  const enter = (pin) => run(async () => {
    const x = await loginPerson(who.id, pin);
    if (!x.ok) { fail(x); return; }
    if (x.must_change || who.change) { setOld(pin); setStep("new1"); return; }
    onLogin(x);
  });
  const second = (pin) => run(async () => {
    if (pin !== first) { setStep("new1"); fail({ why:"differ" }); return; }
    const x = claiming ? await posRpc("pos_claim_owner", { p_name:name.trim(), p_pin:pin }) : await posRpc("pos_change_pin", { p_id:who.id, p_old:old, p_new:pin });
    if (!x.ok) { setStep("new1"); fail(x); return; }
    await rememberPin(x, pin); await refresh(); onLogin(x);
  });
  const link = { width:"100%",marginTop:10,padding:12,background:"none",border:"none",color:"#d1d5db",fontSize:14,cursor:"pointer",fontFamily:"inherit" };
  return (
    <div role="dialog" aria-label="login" style={{ position:"fixed",inset:0,zIndex:1200,background:"var(--bar,#1a1a2e)",overflowY:"auto",fontFamily:"var(--font,'Noto Sans Lao',sans-serif)"}}>
      <div style={{ minHeight:"100%",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:16,boxSizing:"border-box" }}>
        <div style={{ textAlign:"center",marginBottom:18 }}>
          <span className="ppb-logo" style={{ fontSize:30 }}>🥐</span>
          <div style={{ fontSize:20,fontWeight:700,color:"var(--gold,#f4d03f)",letterSpacing:2 }}>PAN PAN BAKE</div>
        </div>
        <div style={{ width:"100%",maxWidth:step==="pick"?460:320 }}>
          {step==="pick" && (<>
            <div style={{ fontSize:18,fontWeight:700,color:"#fff",textAlign:"center",marginBottom:14 }}>{people.length?"ໃຜກຳລັງໃຊ້?":"ເຂົ້າສູ່ລະບົບ"}</div>
            <div style={{ display:"flex",flexWrap:"wrap",justifyContent:"center",gap:10 }}>
              {people.map(x => (
                <button key={x.id} onClick={()=>{ setWho(x); setErr(""); setStep("pin"); }} style={{ padding:"16px 8px",borderRadius:"calc(14px * var(--r,1))",border:me?.id===x.id?"2px solid var(--hi,#f4d03f)":"2px solid transparent",background:"rgba(255,255,255,0.1)",color:"#fff",cursor:"pointer",fontFamily:"inherit",minHeight:78,width:140 }}>
                  <div style={{ fontSize:17,fontWeight:700,overflowWrap:"anywhere" }}>{x.name}</div>
                  <div style={{ fontSize:12,color:ROLE_TINT[x.role],marginTop:3 }}>{ROLES[x.role]?.label}</div>
                </button>
              ))}
            </div>
            {info?.setup && <div style={{ background:"rgba(244,208,63,0.12)",border:"1px solid var(--hi,#f4d03f)",borderRadius:"calc(14px * var(--r,1))",padding:16 }}>
              <div style={{ color:"var(--gold,#fde68a)",fontSize:14,marginBottom:10 }}>ຕັ້ງລະຫັດເຈົ້າຂອງຄັ້ງທຳອິດ: ໃສ່ຊື່ຂອງທ່ານ</div>
              <input aria-label="owner name" value={name} onChange={e=>setName(e.target.value)} maxLength={40} placeholder="ຊື່" style={{ width:"100%",padding:12,borderRadius:"calc(10px * var(--r,1))",border:"none",fontSize:16,boxSizing:"border-box",marginBottom:10 }} />
              <button disabled={!name.trim()} onClick={()=>{ setWho("claim"); setErr(""); setStep("new1"); }} style={{ width:"100%",padding:13,borderRadius:"calc(10px * var(--r,1))",border:"none",background:name.trim()?"var(--hi,#f4d03f)":"#4b5563",color:"var(--ink,#1a1a2e)",fontWeight:700,fontSize:15,cursor:"pointer",fontFamily:"inherit" }}>ຕໍ່ໄປ → ຕັ້ງ PIN</button>
            </div>}
            {!people.length && !info?.setup && <div style={{ color:"#d1d5db",fontSize:14,textAlign:"center",lineHeight:1.7 }}>{info?"ຍັງບໍ່ໄດ້ຕັ້ງຜູ້ໃຊ້ — ແຈ້ງເຈົ້າຂອງ":"ກຳລັງໂຫຼດ... ຕ້ອງມີອິນເຕີເນັດສຳລັບຄັ້ງທຳອິດ"}<br/><button onClick={refresh} style={{ ...link,width:"auto" }}>🔄 ລອງໃໝ່</button></div>}
            {me?.id && people.some(x=>x.id===me.id) && <button onClick={()=>{ setWho({ ...me,change:true }); setErr(""); setStep("pin"); }} style={link}>🔑 ປ່ຽນ PIN ຂອງ {me.name}</button>}
            {onCancel && <button onClick={onCancel} style={{ ...link,background:"rgba(255,255,255,0.1)",borderRadius:"calc(12px * var(--r,1))",color:"#fff",fontWeight:700 }}>← ກັບໄປຂາຍຕໍ່</button>}
            {onLogout && people.length>0 && <button onClick={onLogout} style={link}>🔓 ອອກຈາກລະບົບ</button>}
          </>)}
          {step==="pin" && <PinPad key="pin" title={who.name} sub={who.change?"ໃສ່ PIN ປັດຈຸບັນ":"ໃສ່ PIN ແລ້ວກົດ ✓"} error={err} busy={busy} onDone={enter} onBack={reset} />}
          {step==="new1" && <PinPad key="new1" title="ຕັ້ງ PIN ໃໝ່ຂອງທ່ານ" sub={claiming||who.role==="owner"?"ເລກ 6–8 ຕົວ, ຢ່າບອກໃຜ":"ເລກ 4–8 ຕົວ, ຢ່າບອກໃຜ"} error={err} busy={busy} onDone={(p)=>{ setFirst(p); setErr(""); setStep("new2"); }} onBack={reset} />}
          {step==="new2" && <PinPad key="new2" title="ໃສ່ PIN ໃໝ່ອີກຄັ້ງ" error={err} busy={busy} onDone={second} onBack={()=>setStep("new1")} />}
        </div>
      </div>
    </div>
  );
}

// Asks for an owner's PIN on someone else's login, e.g. to show hidden numbers.
function OwnerAsk({ owners, title, onOk, onCancel }) {
  const [id, setId] = useState(owners[0]?.id);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (pin) => { setBusy(true); setErr(""); const x = await loginPerson(id, pin, false); setBusy(false);  // not kept on a device the owner only visits
    if (x.ok && x.role==="owner" && !x.must_change) onOk({ id, pin, name:x.name }); else setErr(whyText(x.ok ? { why:x.must_change?"must_change":"not_owner" } : x)); };
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",zIndex:1150,display:"flex",alignItems:"center",justifyContent:"center",padding:12 }}>
      <div role="dialog" aria-label="owner pin" style={{ background:"var(--bar,#1a1a2e)",borderRadius:"calc(18px * var(--r,1))",padding:22,width:"100%",maxWidth:340,boxSizing:"border-box",maxHeight:"96vh",overflowY:"auto" }}>
        {!owners.length ? (<><div style={{ color:"#fff",fontSize:15,textAlign:"center",lineHeight:1.7 }}>ເຈົ້າຂອງຍັງບໍ່ໄດ້ຕັ້ງ PIN</div><button onClick={onCancel} style={{ width:"100%",marginTop:12,padding:12,borderRadius:"calc(10px * var(--r,1))",border:"none",fontWeight:700,cursor:"pointer" }}>ປິດ</button></>) : (<>
          {owners.length>1 && <div style={{ display:"flex",gap:6,justifyContent:"center",marginBottom:12,flexWrap:"wrap" }}>{owners.map(o => <button key={o.id} onClick={()=>{setId(o.id);setErr("");}} style={{ padding:"8px 14px",borderRadius:"calc(20px * var(--r,1))",border:"none",background:id===o.id?"var(--hi,#f4d03f)":"rgba(255,255,255,0.12)",color:id===o.id?"var(--ink,#1a1a2e)":"#fff",fontWeight:700,cursor:"pointer" }}>{o.name}</button>)}</div>}
          <PinPad title={title} sub={`PIN ຂອງ ${owners.find(o=>o.id===id)?.name||"ເຈົ້າຂອງ"}`} error={err} busy={busy} onDone={go} onBack={onCancel} />
        </>)}
      </div>
    </div>
  );
}

// Owner page: who may use the POS, and as what.
function PeopleTab({ staff, info, refresh, me, onOpenLogin }) {
  const [key, setKey] = useState(null);     // the owner's id + PIN, kept only while this page is open
  const [msg, setMsg] = useState(null);     // { bad, text }
  const [temp, setTemp] = useState(null);   // { name, pin } shown once
  const [busy, setBusy] = useState(false);
  const [extra, setExtra] = useState("");
  useEffect(() => { refresh(); }, []);
  const people = info?.people || [], owners = people.filter(x => x.role==="owner" && x.ready);
  const box = { background:"var(--card,#fff)",borderRadius:"calc(14px * var(--r,1))",padding:18,border:"1px solid var(--line,#e5e7eb)",marginBottom:14 };
  const bt = (bg,fg) => ({ padding:"10px 14px",borderRadius:"calc(10px * var(--r,1))",border:"none",background:bg,color:fg,fontWeight:700,fontSize:13,cursor:"pointer",fontFamily:"inherit" });
  if (!owners.length) return (
    <div style={box}>
      <div style={{ fontSize:16,fontWeight:700,marginBottom:6 }}>🔑 ຊື່ ແລະ PIN ສ່ວນຕົວ</div>
      <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:12,lineHeight:1.7 }}>{info?.setup?"ເລີ່ມຈາກຕັ້ງ PIN ຂອງເຈົ້າຂອງ":"ຍັງບໍ່ໄດ້ເປີດໃຫ້ຕັ້ງຄ່າ"}</div>
      {info?.setup ? <button onClick={onOpenLogin} style={bt("#1a1a2e","#f4d03f")}>ຕັ້ງ PIN ເຈົ້າຂອງ →</button> : <button onClick={refresh} style={bt("#f3f4f6","#374151")}>🔄 ກວດອີກຄັ້ງ</button>}
    </div>
  );
  if (!key) return <div style={{ ...box,background:"var(--bar,#1a1a2e)",maxWidth:340 }}><OwnerInline owners={owners} me={me} onOk={setKey} /></div>;
  const call = async (fn, args, done) => {
    if (busy) return; setBusy(true); setMsg(null);
    const x = await posRpc(fn, { p_owner:key.id, p_owner_pin:key.pin, ...args });
    await refresh(); setBusy(false);
    if (x.ok) { done && done(); } else { setMsg({ bad:true, text:whyText(x) }); if (["wrong","locked"].includes(x.why)) setKey(null); }
  };
  const save = (x, ch, pin) => call("pos_save_person", { p_id:x.id, p_name:ch.name||x.name, p_role:ch.role||x.role, p_active:ch.active!==false, p_pin:pin||null }, () => { if (pin) setTemp({ name:x.name, pin }); else setMsg({ text:"ບັນທຶກແລ້ວ ✓" }); });
  const newPin = () => { for (;;) { const n = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4,"0"); if (!/^(.)\1+$/.test(n) && !"01234567890".includes(n) && !"9876543210".includes(n)) return n; } };
  const label = (p) => p.nameLao || p.name;
  const list = [...people, ...staff.filter(p => !p.deleted && p.active!==false && !people.some(x=>x.id===p.id)).map(p => ({ id:p.id, name:String(label(p)||"").trim(), role:null, job:p.position }))];
  return (
    <div style={{ maxWidth:760 }}>
      {msg && <div role="status" style={{ ...box,padding:12,fontSize:14,fontWeight:600,color:msg.bad?"#b91c1c":"var(--ok2,#15803d)",background:msg.bad?"#fef2f2":"#f0fdf4" }}>{msg.text}</div>}
      {temp && <div role="alert" style={{ ...box,background:"#fffbeb",border:"2px solid var(--hi,#f4d03f)" }}>
        <div style={{ fontSize:14 }}>PIN ຊົ່ວຄາວຂອງ <b>{temp.name}</b> (ສະແດງຄັ້ງດຽວ)</div>
        <div style={{ fontSize:34,fontWeight:700,letterSpacing:8,margin:"4px 0" }}>{temp.pin}</div>
        <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:10 }}>ບອກສະເພາະ {temp.name}. ຕອນເຂົ້າຄັ້ງທຳອິດ ຕ້ອງຕັ້ງ PIN ຂອງຕົນເອງ.</div>
        <button onClick={()=>setTemp(null)} style={bt("#1a1a2e","#f4d03f")}>ຈົດແລ້ວ ✓</button>
      </div>}
      <div style={box}>
        <div style={{ fontSize:16,fontWeight:700,marginBottom:4 }}>🔑 ໃຜໃຊ້ POS ໄດ້</div>
        <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:10,lineHeight:1.7 }}>ພະນັກງານ: ຂາຍ, ກະ, ຜະລິດ, ບິນມື້ນີ້ · ຜູ້ຈັດການ: ເບິ່ງບິນທັງໝົດ, ບັນຊີ, ຈັດການເມນູ · ເຈົ້າຂອງ: ທຸກຢ່າງ</div>
        {list.map(x => (
          <div key={x.id} data-person={x.name} style={{ display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",padding:"10px 0",borderTop:"1px solid var(--soft,#f3f4f6)" }}>
            <div style={{ flex:"1 1 130px",minWidth:0 }}>
              <div style={{ fontSize:15,fontWeight:700 }}>{x.name}</div>
              <div style={{ fontSize:12,color:"var(--mute,#6b7280)" }}>{x.role?(x.ready?"ໃຊ້ໄດ້":"ຍັງບໍ່ມີ PIN"):(x.job||"ຍັງບໍ່ໃຊ້ POS")}</div>
            </div>
            <select aria-label={`role ${x.name}`} disabled={busy} value={x.role||""} onChange={e=>{ const v=e.target.value; if (!v) { if (window.confirm(`ບໍ່ໃຫ້ ${x.name} ໃຊ້ POS ອີກ?`)) save(x,{ active:false }); } else save(x,{ role:v }, x.role?null:newPin()); }} style={{ padding:"10px 8px",borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",fontSize:14,background:"var(--card,#fff)" }}>
              <option value="">ບໍ່ໃຊ້ POS</option>
              {Object.entries(ROLES).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            {x.role && x.id!==key.id && <button disabled={busy} onClick={()=>{ if (!x.ready || window.confirm(`ອອກ PIN ໃໝ່ໃຫ້ ${x.name}? PIN ເກົ່າຈະໃຊ້ບໍ່ໄດ້`)) save(x,{}, newPin()); }} style={bt("#f3f4f6","#374151")}>PIN ໃໝ່</button>}
          </div>
        ))}
        <div style={{ display:"flex",gap:8,marginTop:12 }}>
          <input aria-label="other name" value={extra} onChange={e=>setExtra(e.target.value)} maxLength={40} placeholder="ເພີ່ມຄົນອື່ນ: ຊື່" style={{ flex:1,minWidth:0,padding:10,borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",fontSize:14 }} />
          <button disabled={!extra.trim()||busy} onClick={()=>{ const n=extra.trim(); setExtra(""); save({ id:"p-"+genId(), name:n, role:"cashier" },{}, newPin()); }} style={bt(extra.trim()?"#1a1a2e":"#e5e7eb",extra.trim()?"#f4d03f":"#9ca3af")}>+ ເພີ່ມ</button>
        </div>
      </div>
      <div style={{ ...box,border:info.enforce?"2px solid #86efac":"2px solid #fcd34d" }}>
        <div style={{ fontSize:15,fontWeight:700,marginBottom:6 }}>{info.enforce?"✅ ທຸກເຄື່ອງໃຊ້ຊື່ສ່ວນຕົວແລ້ວ":"ຂັ້ນຕອນສຸດທ້າຍ: ເລີ່ມໃຊ້ທຸກເຄື່ອງ"}</div>
        {!info.enforce && <><div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginBottom:10,lineHeight:1.7 }}>ເມື່ອທຸກຄົນມີ PIN ແລ້ວ ກົດປຸ່ມນີ້. ເຄື່ອງທີ່ຍັງໃຊ້ແບບເກົ່າ ຈະໃຫ້ເລືອກຊື່ ພາຍໃນ 5 ນາທີ (ຫຼັງຂາຍບິນທີ່ຄ້າງຢູ່ແລ້ວ).</div>
        <button disabled={busy} onClick={()=>{ if (window.confirm("ເລີ່ມໃຊ້ຊື່ສ່ວນຕົວທຸກເຄື່ອງ?")) call("pos_enforce",{ p_on:true },()=>setMsg({ text:"ເລີ່ມໃຊ້ແລ້ວ ✓" })); }} style={bt("#16a34a","#fff")}>ເລີ່ມໃຊ້ຊື່ສ່ວນຕົວ</button></>}
      </div>
    </div>
  );
}
function OwnerInline({ owners, me, onOk }) {
  const [id, setId] = useState(owners.find(o=>o.id===me?.id)?.id || owners[0].id);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (pin) => { setBusy(true); setErr(""); const x = await posRpc("pos_login", { p_id:id, p_pin:pin }); setBusy(false); if (x.ok && x.role==="owner" && !x.must_change) onOk({ id, pin }); else setErr(whyText(x.ok?{ why:"must_change" }:x)); };
  return <>
    {owners.length>1 && <div style={{ display:"flex",gap:6,justifyContent:"center",marginBottom:12,flexWrap:"wrap" }}>{owners.map(o => <button key={o.id} onClick={()=>{setId(o.id);setErr("");}} style={{ padding:"8px 14px",borderRadius:"calc(20px * var(--r,1))",border:"none",background:id===o.id?"var(--hi,#f4d03f)":"rgba(255,255,255,0.12)",color:id===o.id?"var(--ink,#1a1a2e)":"#fff",fontWeight:700,cursor:"pointer" }}>{o.name}</button>)}</div>}
    <PinPad title="🔑 ຈັດການຜູ້ໃຊ້" sub={`ໃສ່ PIN ຂອງ ${owners.find(o=>o.id===id)?.name}`} error={err} busy={busy} onDone={go} />
  </>;
}

// ============================================================
// CUSTOMER ORDERS (ອໍເດີ້)
// Orders taken ahead, what is in the shop now, and what to bake. They hold names and
// phone numbers, so they never touch the open tables: the database hands them only to a
// device that has a key made with a staff PIN.
// Three kinds of record share one list: an order, a baking round ("bake") and the last
// hand count of one product ("count").
// ============================================================
const ORDER_FROM = [["page","Page"],["fb","Facebook"],["wa","WhatsApp"],["tel","ໂທ"],["shop","ໜ້າຮ້ານ"]];
const ORDER_HOW = [["pickup","ມາຮັບເອງ"],["city","ສົ່ງໃນເມືອງ"],["courier","ຝາກຂົນສົ່ງ"]];
const ORDER_TAG = "ord:";   // a cart that belongs to an order carries this in front of the order id
const ORDER_TAB = { id:"orders", label:"📅 ອໍເດີ້" };
const dayPlus = (d, n) => { const x = new Date(d+"T00:00:00"); x.setDate(x.getDate()+n); return localDay(x); };
const shortDay = (d) => d ? d.split("-").reverse().slice(0,2).join("/") : "";
const nearDay = (d) => { const t = localDay(new Date()); return d===t ? "ມື້ນີ້" : d===dayPlus(t,1) ? "ມື້ອື່ນ" : ""; };
const ordTotal = (o) => (o.items||[]).reduce((a,i) => a + i.price*i.qty, 0);
const ordName = (o) => `ອໍເດີ້${o.no ? ` #${o.no}` : ""}`;
const loafName = (n) => String(n||"").trim();

/** Everything the screen shows, worked out from the saved records and the bills.
 *  In the shop now = last count + baked since − sold at the counter since − orders
 *  handed over since. A bill that belongs to an order is not a counter sale: the loaf
 *  leaves when the order does, which can be days after it was paid. */
function orderBook(docs, sales, skipId) {
  const today = localDay(new Date()), ms = (t) => Date.parse(t) || 0;
  const bills = new Map(sales.map(s => [s.id, s]));
  const orders = [], bakes = [], base = {};
  docs.forEach(d => {
    const x = { ...d.data, id:d.id, no:d.no };
    if (d.kind === "order") {
      const b = x.saleId ? bills.get(x.saleId) : null;
      orders.push({ ...x, total:ordTotal(x), bill:b, paid:!!x.saleId && x.saleId !== x.voidedSale && !(b && (b.voided || b.deleted)), open:!x.cancelled && !x.doneAt });
    } else if (d.kind === "bake") { if (!x.deleted) bakes.push(x); }
    else if (x.itemId) base[x.itemId] = { qty:Number(x.qty)||0, at:ms(x.at) };
  });
  const have = {}, need = {}, plan = {};
  bakes.filter(b => b.doneAt).sort((a,b) => ms(a.doneAt)-ms(b.doneAt)).forEach(b => (b.items||[]).forEach(i => { if (!base[i.id]) base[i.id] = { qty:0, at:ms(b.doneAt)-1 }; }));
  Object.entries(base).forEach(([id,b]) => { have[id] = b.qty; });
  const move = (items, t, sign) => (items||[]).forEach(i => { const id = String(i.id); if (base[id] && t > base[id].at) have[id] += sign*(Number(i.qty)||0); });
  const linked = new Set(orders.map(o => o.saleId).filter(Boolean));
  const from = Math.min(...Object.values(base).map(b => b.at));
  sales.forEach(s => { if (!s.voided && !s.deleted && !linked.has(s.id) && ms(s.date) > from) move(s.items, ms(s.date), -1); });
  bakes.forEach(b => { if (b.doneAt) move(b.items, ms(b.doneAt), 1); });
  orders.forEach(o => { if (!o.cancelled && o.doneAt) move(o.items, ms(o.doneAt), -1); });
  const add = (to, items, d) => (items||[]).forEach(i => { const m = to[i.id] = to[i.id] || {}; m[d] = (m[d]||0) + (Number(i.qty)||0); });
  orders.forEach(o => { if (o.open && o.id !== skipId) add(need, o.items.filter(i => !i.custom), o.date < today ? today : o.date); });
  // A round whose day has passed without "baked" is not bread anyone can count on.
  bakes.forEach(b => { if (!b.doneAt && b.date >= today) add(plan, b.items, b.date); });
  const of = (id) => {
    const n = need[id]||{}, p = plan[id]||{}, sum = (m) => Object.values(m).reduce((a,v) => a+v, 0);
    let bal = Math.max(0, have[id]||0), low = null;
    const days = [...new Set([today, ...Object.keys(n), ...Object.keys(p)])].sort().map(d => {
      bal += (p[d]||0) - (n[d]||0);
      if (bal < 0 && !low) low = d;
      return { d, need:n[d]||0, plan:p[d]||0, bal };
    });
    const worst = Math.min(...days.map(x => x.bal));
    // Free on a day: what is left then, without taking bread a later order needs.
    const free = (d) => { const day = d && d > today ? d : today, at = days.filter(x => x.d <= day).pop().bal; return Math.min(at, ...days.filter(x => x.d > day).map(x => x.bal)); };
    return { counted:id in base, have:Math.max(0, have[id]||0), off:(have[id]||0) < 0, need:sum(n), plan:sum(p), left:bal, short:Math.max(0,-worst), shortBy:low, days, free };
  };
  return { orders, bakes, of, today, touched:[...new Set([...Object.keys(need), ...Object.keys(plan), ...Object.keys(have).filter(id => have[id] > 0)])], linked };
}

/** Products the stock list always shows: the sourdough loaves. */
const loafMenu = (menu) => menu.filter(m => m.cat === "bakery" && !m.hidden && menuGroup(m) === "sourdough");

// Each change is kept on the device until the database confirms it, so an order taken
// without internet is never lost; it gets its number once it is sent.
function useOrders(session, sales) {
  const id = session?.id;
  const [docs, setDocs] = useState(() => stor.get("orders", []));
  const [wait, setWait] = useState(() => stor.get("ordersWait", []));
  const [key, setKey] = useState(() => stor.get("orderKeys", {})[id] || null);
  const [why, setWhy] = useState("");
  const busy = useRef(false), again = useRef(false);
  useEffect(() => { const f = () => setKey(stor.get("orderKeys", {})[id] || null); f(); window.addEventListener("ppb-order-key", f); return () => window.removeEventListener("ppb-order-key", f); }, [id]);
  const sync = useCallback(async () => {
    if (!key) return;
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    try {
      const mine = stor.get("ordersWait", []).slice(0, 100), had = stor.get("orders", []);
      const x = await posRpc("pos_orders", { p_key:key, p_since:had.reduce((a,d) => Math.max(a, d.rev), 0), p_push:mine.map(({ id, kind, patch }) => ({ id, kind, patch })) });
      if (!x?.ok) {
        setWhy(x?.why || "server");
        if (x?.why === "key") { const k = stor.get("orderKeys", {}); delete k[id]; stor.set("orderKeys", k); setKey(null); }
        return;
      }
      setWhy("");
      if (x.rows.length) { const m = new Map(had.map(d => [d.id, d])); x.rows.forEach(d => m.set(d.id, d)); const u = [...m.values()]; stor.set("orders", u); setDocs(u); }
      if (mine.length) { const sent = new Set(mine.map(w => w.n)), u = stor.get("ordersWait", []).filter(w => !sent.has(w.n)); stor.set("ordersWait", u); setWait(u); if (u.length) again.current = true; }
      if (x.bad?.length) alert("⚠️ ບໍ່ໄດ້ບັນທຶກ ອໍເດີ້ ບາງລາຍການ — ຂໍ້ມູນຍາວເກີນໄປ");
    } finally { busy.current = false; if (again.current) { again.current = false; setTimeout(sync, 50); } }
  }, [key, id]);
  useEffect(() => {
    if (!key) return;
    sync();
    const t = setInterval(() => { if (!document.hidden) sync(); }, 20000), f = () => { if (!document.hidden) sync(); };
    document.addEventListener("visibilitychange", f); window.addEventListener("online", f);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", f); window.removeEventListener("online", f); };
  }, [sync, key]);
  const save = (docId, kind, patch) => {
    const u = [...stor.get("ordersWait", []), { n:genId(), id:docId, kind, patch }];
    if (!stor.set("ordersWait", u)) { alert("⚠️ ເຄື່ອງນີ້ເຕັມ — ບໍ່ໄດ້ບັນທຶກ"); return false; }
    setWait(u); setTimeout(sync, 0); return true;
  };
  const shown = new Map(docs.map(d => [d.id, d]));
  wait.forEach(w => { const d = shown.get(w.id) || { id:w.id, kind:w.kind, no:null, data:{} }; shown.set(w.id, { ...d, data:{ ...d.data, ...w.patch } }); });
  // A cancelled bill is noted on the order itself, so devices without that bill show it as unpaid too.
  useEffect(() => {
    if (!key) return;
    const gone = new Set(sales.filter(s => s.voided || s.deleted).map(s => s.id));
    shown.forEach(d => { if (d.kind === "order" && d.data.saleId && d.data.saleId !== d.data.voidedSale && gone.has(d.data.saleId)) save(d.id, "order", { voidedSale:d.data.saleId }); });
  }, [sales, docs, wait, key]);
  const unlock = async (pin) => { const x = await posRpc("pos_order_key", { p_id:id, p_pin:pin }); if (x?.ok) keepOrderKey(id, x.key); return x || { ok:false, why:"server" }; };
  return { docs:[...shown.values()], waiting:wait.length, why, ready:!!key, sync, save, unlock };
}
const keepOrderKey = (id, key) => { stor.set("orderKeys", { ...stor.get("orderKeys", {}), [id]:key }); window.dispatchEvent(new Event("ppb-order-key")); };

const oBtn = (bg, fg, more) => ({ minHeight:44,padding:"0 14px",borderRadius:"calc(10px * var(--r,1))",border:"none",background:bg,color:fg,fontWeight:700,fontSize:14,cursor:"pointer",fontFamily:"inherit",...more });
const oLine = (more) => oBtn("var(--card,#fff)", "var(--ink2,#374151)", { border:"1px solid var(--line2,#d1d5db)", ...more });
const oPick = (on) => on ? oBtn("var(--bar,#1a1a2e)", "var(--gold,#f4d03f)") : oLine({ fontWeight:600 });
const oField = { width:"100%",height:48,padding:"0 12px",borderRadius:"calc(10px * var(--r,1))",border:"1px solid var(--line2,#d1d5db)",fontSize:16,boxSizing:"border-box",fontFamily:"inherit",background:"var(--card,#fff)",color:"var(--ink,#1a1a2e)" };
const oCard = { background:"var(--card,#fff)",border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(12px * var(--r,1))" };

function Stepper({ qty, onChange, name }) {
  const b = { width:44,height:44,border:"none",background:"var(--soft,#f3f4f6)",color:"var(--ink,#1a1a2e)",fontSize:22,fontWeight:700,cursor:"pointer",borderRadius:"calc(10px * var(--r,1))",flexShrink:0 };
  return (
    <span style={{ display:"inline-flex",alignItems:"center",gap:4,flexShrink:0 }}>
      <button type="button" aria-label={`${name} −`} onClick={()=>onChange(Math.max(0,qty-1))} style={b}>−</button>
      <input aria-label={name} inputMode="numeric" value={qty} onFocus={e=>e.target.select()} onChange={e=>onChange(Math.min(9999,Number(e.target.value.replace(/\D/g,""))||0))} style={{ width:48,height:44,textAlign:"center",fontSize:18,fontWeight:700,border:"1px solid var(--line,#e5e7eb)",borderRadius:"calc(8px * var(--r,1))",boxSizing:"border-box",fontFamily:"inherit",color:"var(--ink,#1a1a2e)",background:"var(--card,#fff)" }} />
      <button type="button" aria-label={`${name} +`} onClick={()=>onChange(qty+1)} style={b}>+</button>
    </span>
  );
}

function OrderSheet({ title, onClose, children, foot, max = 560 }) {
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.6)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:10,boxSizing:"border-box" }}>
      <div role="dialog" aria-label={title} style={{ background:"var(--card,#fff)",color:"var(--ink,#1a1a2e)",borderRadius:"calc(16px * var(--r,1))",maxWidth:max,width:"100%",maxHeight:"96vh",display:"flex",flexDirection:"column",boxSizing:"border-box",overflow:"hidden" }}>
        <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 10px 10px 18px",borderBottom:"1px solid var(--line,#e5e7eb)",flexShrink:0 }}>
          <div style={{ fontSize:19,fontWeight:700 }}>{title}</div>
          <button aria-label="close" onClick={onClose} style={oBtn("var(--soft,#f3f4f6)","var(--ink2,#374151)",{ width:44,padding:0,fontSize:18 })}>✕</button>
        </div>
        <div style={{ overflowY:"auto",padding:"14px 18px",flex:1,minHeight:0 }}>{children}</div>
        {foot && <div style={{ padding:"12px 18px",borderTop:"1px solid var(--line,#e5e7eb)",flexShrink:0,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap" }}>{foot}</div>}
      </div>
    </div>
  );
}

/** Quantities per product, with the sourdough loaves ready and a search for the rest. */
function ItemPicker({ menu, items, setItems, hint, prices }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const loaves = loafMenu(menu), qtyOf = (id) => items.find(i => i.id === id)?.qty || 0;
  const set = (m, qty) => setItems(qty <= 0 ? items.filter(i => i.id !== String(m.id)) : items.some(i => i.id === String(m.id)) ? items.map(i => i.id === String(m.id) ? { ...i, qty } : i)
    : [...items, { id:String(m.id), name:loafName(m.name), nameLao:loafName(m.nameLao), price:Number(m.price)||0, qty, ...(m.custom?{ custom:true }:{}) }]);
  const found = t ? menu.filter(m => !m.hidden && !PRICED_ELSEWHERE.includes(m.cat) && !loaves.includes(m) && `${m.name||""} ${m.nameLao||""}`.toLowerCase().includes(t)).slice(0, 12) : [];
  const others = items.filter(i => !loaves.some(m => String(m.id) === i.id) && !found.some(m => String(m.id) === i.id));
  const row = (m) => { const id = String(m.id), qty = qtyOf(id), kept = items.find(i => i.id === id), h = hint?.(id, qty); return (
    <div key={id} data-item={id} style={{ display:"flex",alignItems:"center",gap:10,padding:"6px 0",borderBottom:"1px solid var(--soft,#f3f4f6)" }}>
      <div style={{ flex:1,minWidth:0 }}>
        <div style={{ fontSize:15,fontWeight:qty?700:600 }}>{loafName(m.name)}</div>
        <div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>{prices && formatKip(kept ? kept.price : m.price)}{h && <span style={{ color:h.bad?"var(--bad,#dc2626)":h.quiet?"inherit":"var(--ok2,#15803d)",fontWeight:h.quiet?400:700 }}>{prices?" · ":""}{h.text}</span>}</div>
      </div>
      <Stepper name={loafName(m.name)} qty={qty} onChange={n=>set(m,n)} />
    </div>); };
  return (<>
    {loaves.map(row)}
    {others.map(i => row({ ...i }))}
    <input value={q} onChange={e=>setQ(e.target.value)} aria-label="find product" placeholder="🔍 ຫາສິນຄ້າອື່ນ" style={{ ...oField,margin:"10px 0 4px" }} />
    {found.map(row)}
    {t && !found.length && <div style={{ fontSize:14,color:"var(--mute,#6b7280)",padding:"8px 0" }}>ບໍ່ພົບສິນຄ້າ</div>}
  </>);
}

const orderText = (o) => [`Pan Pan Bake — ${ordName(o)}`, o.name && `ຊື່: ${o.name}`, o.phone && `ເບີ: ${o.phone}`, "",
  ...o.items.map(i => `• ${i.name} × ${i.qty} = ${formatKip(i.price*i.qty)}`), o.sliced && "(ສະໄລ້)", `ລວມ: ${formatKip(ordTotal(o))}`, "",
  `${o.how==="pickup"?"ມາຮັບ":"ສົ່ງ"}ວັນທີ: ${dayLabel(o.date)}${o.time?` · ${o.time}`:""}`, o.how!=="pickup" && o.place && `ບ່ອນສົ່ງ: ${o.place}`, o.paid ? "ການຈ່າຍ: ຈ່າຍແລ້ວ" : "ການຈ່າຍ: ຍັງບໍ່ຈ່າຍ"].filter(x => x !== false && x !== undefined && x !== null && x !== "" || x === "").join("\n").replace(/\n{3,}/g,"\n\n");

function OrderForm({ order, docs, sales, menu, onSave, onCancelOrder, onLink, onStep, onClose }) {
  const today = localDay(new Date());
  const [o, setO] = useState(() => order ? { ...order } : { items:[], name:"", phone:"", from:"page", date:"", time:"", how:"pickup", place:"", note:"", sliced:false });
  const [custom, setCustom] = useState(false);
  const [tried, setTried] = useState(false);
  const [copied, setCopied] = useState(false);
  const put = (p) => setO(x => ({ ...x, ...p }));
  const book = orderBook(docs, sales, order?.id), locked = !!order && (order.paid || !order.open);
  const total = ordTotal(o);
  const miss = [!o.items.length && "ສິນຄ້າ", !o.name.trim() && !o.phone.trim() && "ຊື່ ຫຼື ເບີໂທ", !o.date && "ວັນທີ"].filter(Boolean);
  const hint = (id, qty) => { const s = book.of(id); if (!o.date && !qty && !s.counted) return null; const f = s.free(o.date), left = f - qty;
    return qty && left < 0 ? { bad:true, text:`ຂາດ ${-left} — ຕ້ອງອົບເພີ່ມ` } : f > 0 ? { text:`ຮັບໄດ້ ${f}` } : { quiet:true, text:s.counted||s.plan ? "ໝົດ — ຕ້ອງອົບ" : "ຍັງບໍ່ໄດ້ນັບ" }; };
  const save = () => { if (miss.length) { setTried(true); return; }
    onSave({ items:o.items, name:o.name.trim(), phone:o.phone.trim(), from:o.from, date:o.date, time:o.time.trim(), how:o.how, place:o.place.trim(), note:o.note.trim(), sliced:!!o.sliced }); };
  const bills = order && !order.paid && !order.cancelled ? sales.filter(s => !s.voided && !s.deleted && s.payment !== "foc" && !book.linked.has(s.id) && (s.total||0)-(s.discount||0) === order.total && Date.now()-Date.parse(s.date) < 7*864e5).slice(-4).reverse() : [];
  const copy = async () => { const t = orderText({ ...order, ...o, paid:order.paid }); try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); } setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const head = (t) => <div style={{ fontSize:14,fontWeight:700,color:"var(--ink2,#374151)",margin:"14px 0 6px" }}>{t}</div>;
  const days = [[today,"ມື້ນີ້"],[dayPlus(today,1),"ມື້ອື່ນ"],[dayPlus(today,2),shortDay(dayPlus(today,2))],[dayPlus(today,3),shortDay(dayPlus(today,3))]];
  return (
    <OrderSheet max={880} title={order ? ordName(order) : "ອໍເດີ້ໃໝ່"} onClose={onClose} foot={<>
      <div style={{ flex:"1 1 100px" }}><div style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>ລວມ</div><div style={{ fontSize:20,fontWeight:700 }}>{formatKip(total)}</div></div>
      {tried && miss.length>0 && <div role="alert" style={{ flex:"1 1 160px",fontSize:14,fontWeight:700,color:"var(--bad,#dc2626)" }}>ຍັງຂາດ: {miss.join(", ")}</div>}
      <button onClick={save} style={oBtn("var(--ok2,#15803d)","#fff",{ flex:"1 1 150px",minHeight:50,fontSize:16 })}>ບັນທຶກອໍເດີ້</button>
    </>}>
      <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,340px),1fr))",gap:"0 26px" }}>
        <div>
          {head("ວັນທີ ຮັບ ຫຼື ສົ່ງ")}
          <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
            {days.map(([d,t]) => <button key={d} aria-pressed={o.date===d} onClick={()=>put({ date:d })} style={oPick(o.date===d)}>{t}</button>)}
            <input type="date" aria-label="order date" min={order?undefined:today} value={o.date} onChange={e=>put({ date:e.target.value })} style={{ ...oField,width:150,height:44,fontSize:15 }} />
          </div>
          {head("ສິນຄ້າ")}
          {locked ? <div>
            {o.items.map(i => <div key={i.id} style={{ display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:"1px solid var(--soft,#f3f4f6)",fontSize:15 }}><span>{i.name} × {i.qty}</span><b>{formatKip(i.price*i.qty)}</b></div>)}
            <div style={{ fontSize:13,color:"var(--mute,#6b7280)",marginTop:6 }}>{order.paid ? "ຈ່າຍແລ້ວ ຈຶ່ງແກ້ສິນຄ້າບໍ່ໄດ້ — ຍົກເລີກບິນໃນ ປະຫວັດ ກ່ອນ" : "ອໍເດີ້ນີ້ປິດແລ້ວ"}</div>
          </div> : <>
            <ItemPicker menu={menu} items={o.items} setItems={items=>put({ items })} hint={hint} prices />
            <button onClick={()=>setCustom(true)} style={oLine({ borderStyle:"dashed",width:"100%",marginTop:6 })}>＋ ສັ່ງພິເສດ (ໃສ່ຊື່ ແລະ ລາຄາເອງ)</button>
          </>}
          <label style={{ display:"flex",alignItems:"center",gap:10,minHeight:48,fontSize:15,fontWeight:600,cursor:"pointer" }}><input type="checkbox" checked={!!o.sliced} onChange={e=>put({ sliced:e.target.checked })} style={{ width:22,height:22 }} />ສະໄລ້ໃຫ້ລູກຄ້າ</label>
        </div>
        <div>
          {head("ລູກຄ້າ")}
          <input aria-label="customer" value={o.name} onChange={e=>put({ name:e.target.value })} maxLength={80} placeholder="ຊື່ລູກຄ້າ" style={oField} />
          <input aria-label="phone" type="tel" value={o.phone} onChange={e=>put({ phone:e.target.value })} maxLength={30} placeholder="ເບີໂທ" style={{ ...oField,marginTop:8 }} />
          {head("ສັ່ງທາງ")}
          <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>{ORDER_FROM.map(([id,t]) => <button key={id} aria-pressed={o.from===id} onClick={()=>put({ from:id })} style={oPick(o.from===id)}>{t}</button>)}</div>
          {head("ຮັບແບບໃດ")}
          <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>{ORDER_HOW.map(([id,t]) => <button key={id} aria-pressed={o.how===id} onClick={()=>put({ how:id })} style={oPick(o.how===id)}>{t}</button>)}</div>
          {o.how!=="pickup" && <input aria-label="place" value={o.place} onChange={e=>put({ place:e.target.value })} maxLength={200} placeholder={o.how==="courier"?"ບໍລິສັດຂົນສົ່ງ ແລະ ສາຂາ":"ບ້ານ ຫຼື ຈຸດສັງເກດ"} style={{ ...oField,marginTop:8 }} />}
          <input aria-label="time" value={o.time} onChange={e=>put({ time:e.target.value })} maxLength={30} placeholder="ເວລາ (ເຊັ່ນ 18:00)" style={{ ...oField,marginTop:8 }} />
          <input aria-label="note" value={o.note} onChange={e=>put({ note:e.target.value })} maxLength={300} placeholder="ໝາຍເຫດ" style={{ ...oField,marginTop:8 }} />
          {order && <>
            {head("ຈັດການອໍເດີ້")}
            <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
              <button onClick={copy} style={oLine()}>{copied ? "ສຳເນົາແລ້ວ ✓" : "ສຳເນົາສະຫຼຸບໃຫ້ລູກຄ້າ"}</button>
              {!order.cancelled && (order.doneAt ? <button onClick={()=>onStep({ doneAt:null })} style={oLine()}>ຍັງບໍ່ໄດ້ສົ່ງ (ຖອນຄືນ)</button> : order.readyAt && <button onClick={()=>onStep({ readyAt:null })} style={oLine()}>ຍັງບໍ່ກຽມ (ຖອນຄືນ)</button>)}
              {order.cancelled ? <button onClick={()=>onStep({ cancelled:false })} style={oLine()}>ເອົາອໍເດີ້ຄືນມາ</button> : !order.doneAt && <button onClick={onCancelOrder} style={oLine({ color:"var(--bad,#dc2626)",borderColor:"#fecaca" })}>ຍົກເລີກອໍເດີ້</button>}
            </div>
            {bills.length>0 && <div data-bills style={{ marginTop:12,padding:12,background:"var(--panel,#f9f6f0)",borderRadius:"calc(10px * var(--r,1))" }}>
              <div style={{ fontSize:14,fontWeight:700 }}>ເກັບເງິນໄປແລ້ວບໍ?</div>
              <div style={{ fontSize:13,color:"var(--mute,#6b7280)",margin:"2px 0 8px" }}>ບິນທີ່ຍອດເທົ່າກັນ — ກົດເພື່ອຜູກກັບອໍເດີ້ນີ້ ໂດຍບໍ່ສ້າງບິນໃໝ່</div>
              {bills.map(s => <button key={s.id} onClick={()=>onLink(s)} style={oLine({ width:"100%",minHeight:48,height:"auto",padding:"6px 12px",marginBottom:6,textAlign:"left",fontWeight:600 })}>{fmtDT(s.date)} · {payInfo(s.payment).lao} · {(s.items||[]).map(i => `${i.name} × ${i.qty}`).join(", ").slice(0,70)}</button>)}
            </div>}
          </>}
        </div>
      </div>
      {custom && <CustomItemModal item={null} onCancel={()=>setCustom(false)} onSave={c=>{ put({ items:[...o.items,{ id:c.id,name:c.name,nameLao:c.nameLao,price:c.price,qty:c.qty,custom:true }] }); setCustom(false); }} />}
    </OrderSheet>
  );
}

// A round is planned with this form, and later confirmed with what really came out.
function BakeForm({ round, start, finish, menu, book, onSave, onDelete, onClose }) {
  const [date, setDate] = useState(round?.date || start?.date || dayPlus(book.today, 1));
  const [time, setTime] = useState(round?.time || "");
  const [items, setItems] = useState(round?.items || start?.items || []);
  const hint = (id) => { const s = book.of(id), d = s.days.filter(x => x.d <= date).pop(); const own = !round || round.date > date ? 0 : (round.items.find(i => i.id === id)?.qty || 0); const lack = Math.max(0, -((d?.bal ?? 0) - own)); return lack ? { bad:true, text:`ອໍເດີ້ຂາດ ${lack}` } : s.need ? { text:`ອໍເດີ້ ${s.need} · ພໍແລ້ວ` } : null; };
  const n = items.reduce((a,i) => a+i.qty, 0);
  return (
    <OrderSheet title={finish ? "ອົບແລ້ວ — ໄດ້ຈັກກ້ອນ?" : "ແຜນອົບ"} onClose={onClose} foot={<>
      {round && !finish && <button onClick={onDelete} style={oLine({ color:"var(--bad,#dc2626)",borderColor:"#fecaca" })}>ລຶບແຜນ</button>}
      <button disabled={!n || !date} onClick={()=>onSave({ date, time:time.trim(), items:items.map(({ id, name, qty }) => ({ id, name, qty })) })} style={oBtn(n&&date?"var(--ok2,#15803d)":"var(--line,#e5e7eb)",n&&date?"#fff":"var(--mute,#6b7280)",{ flex:1,minHeight:50,fontSize:16 })}>{finish ? `ເພີ່ມເຂົ້າສະຕັອກ ${n}` : `ບັນທຶກແຜນ ${n}`}</button>
    </>}>
      {!finish && <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:8 }}>
        <input type="date" aria-label="bake date" min={book.today} value={date} onChange={e=>setDate(e.target.value)} style={{ ...oField,flex:"1 1 150px",width:"auto" }} />
        <input aria-label="round" value={time} onChange={e=>setTime(e.target.value)} maxLength={30} placeholder="ຮອບ (ເຊັ່ນ ເຊົ້າ)" style={{ ...oField,flex:"1 1 150px",width:"auto" }} />
      </div>}
      {finish && <div style={{ fontSize:14,color:"var(--mute,#6b7280)",marginBottom:6 }}>ແກ້ຈຳນວນໃຫ້ຕົງກັບທີ່ອົບໄດ້ແທ້</div>}
      <ItemPicker menu={menu} items={items} setItems={setItems} hint={finish?undefined:hint} />
    </OrderSheet>
  );
}

function OrdersView({ api, tabs, menu, sales, canPay, onPay, mode }) {
  const [part, setPart] = useState("list");
  const [show, setShow] = useState("open");
  const [q, setQ] = useState("");
  const [form, setForm] = useState(null);     // "new" or an order id
  const [bake, setBake] = useState(null);     // { round?, start?, finish? }
  const [count, setCount] = useState(null);   // { id, name, qty }
  const [pinErr, setPinErr] = useState(""), [pinBusy, setPinBusy] = useState(false);
  const vp = useWindowSize(), wide = mode !== "phone" && vp.width >= 1000;
  const book = orderBook(api.docs, sales), { today } = book;
  const now = () => new Date().toISOString();
  const open = book.orders.filter(o => o.open), unpaid = book.orders.filter(o => !o.paid && !o.cancelled), done = book.orders.filter(o => !o.open && (o.paid || o.cancelled));
  // handed over, money still to come: kept apart from orders that are simply not paid yet
  const owing = unpaid.filter(o => o.doneAt), owed = owing.reduce((a,o) => a+o.total, 0);
  const waited = (o) => Math.round((new Date(today+"T00:00") - new Date(localDay(o.doneAt)+"T00:00"))/864e5);
  const t = plainText(q), digits = q.replace(/\D/g,"");
  const match = (o) => !t || plainText(`${ordName(o)} ${o.name} ${o.place||""} ${o.note||""} ${(o.items||[]).map(i=>i.name).join(" ")}`).includes(t) || (digits.length>1 && String(o.phone||"").replace(/\D/g,"").includes(digits));
  const list = (show==="open" ? open : show==="unpaid" ? unpaid : done).filter(match);
  const late = (o) => o.open && o.date < today;
  const groups = show==="done" ? [["", list.sort((a,b) => Date.parse(b.doneAt||0)-Date.parse(a.doneAt||0) || (b.no||1e9)-(a.no||1e9)).slice(0,80)]]
    : Object.entries(list.reduce((g,o) => { const k = o.doneAt ? "owing" : late(o) ? "late" : o.date; (g[k] = g[k] || []).push(o); return g; }, {})).sort(([a],[b]) => { const at = (k) => k==="owing" ? "0" : k==="late" ? "1" : k; return at(a).localeCompare(at(b)); }).map(([d,l]) => [d, l.sort((a,b) => (d==="owing" ? Date.parse(a.doneAt)-Date.parse(b.doneAt) : 0) || (a.no||1e9)-(b.no||1e9))]);
  const tally = (l) => Object.values(l.reduce((m,o) => { o.items.forEach(i => { (m[i.id] = m[i.id] || { name:i.name, qty:0 }).qty += i.qty; }); return m; }, {})).sort((a,b) => b.qty-a.qty);

  const step = (o) => {
    if (!o.readyAt) { api.save(o.id, "order", { readyAt:now() }); return; }
    if (!o.paid && !window.confirm(`${ordName(o)}: ສົ່ງແລ້ວ ແຕ່ຍັງບໍ່ໄດ້ຮັບເງິນ ${formatKip(o.total)}?\n\nຈະເກັບໄວ້ໃນ "ຍັງບໍ່ຈ່າຍ" ຈົນກວ່າຈະໄດ້ຮັບເງິນ.`)) return;
    api.save(o.id, "order", { doneAt:now() });
  };
  const cancel = (o) => { if (!window.confirm(`ຍົກເລີກ ${ordName(o)}?${o.paid ? "\n\nອໍເດີ້ນີ້ຈ່າຍແລ້ວ — ຖ້າຄືນເງິນ ຕ້ອງຍົກເລີກບິນໃນ ປະຫວັດ ນຳ." : ""}`)) return; api.save(o.id, "order", { cancelled:true }); setForm(null); };

  const pill = (bg, fg, text) => <span style={{ background:bg,color:fg,fontSize:13,fontWeight:700,padding:"3px 9px",borderRadius:"calc(8px * var(--r,1))",whiteSpace:"nowrap" }}>{text}</span>;
  const card = (o) => (
    <div key={o.id} data-order={o.no||o.id} style={{ ...oCard,padding:12,marginBottom:8,borderLeft:`5px solid ${o.cancelled?"var(--line2,#d1d5db)":o.doneAt?(o.paid?"var(--ok,#16a34a)":"var(--bad,#dc2626)"):o.readyAt?"#2563eb":late(o)?"var(--bad,#dc2626)":"var(--amber,#d97706)"}`,opacity:o.cancelled?0.65:1 }}>
      <button onClick={()=>setForm(o.id)} aria-label={`open ${ordName(o)}`} style={{ display:"block",width:"100%",textAlign:"left",background:"none",border:"none",padding:0,cursor:"pointer",fontFamily:"inherit",color:"var(--ink,#1a1a2e)" }}>
        <div style={{ display:"flex",gap:8,alignItems:"baseline",flexWrap:"wrap" }}>
          <span style={{ fontSize:17,fontWeight:700 }}>{o.no ? `#${o.no}` : "ລໍສົ່ງ"}</span>
          <span style={{ fontSize:16,fontWeight:700,overflowWrap:"anywhere" }}>{o.name || o.phone}</span>
          <span style={{ fontSize:13,color:"var(--mute,#6b7280)" }}>{ORDER_FROM.find(x => x[0]===o.from)?.[1]}</span>
          <span style={{ marginLeft:"auto",fontSize:16,fontWeight:700 }}>{formatKip(o.total)}</span>
        </div>
        <div style={{ fontSize:15,marginTop:4,lineHeight:1.5 }}>{o.items.map(i => `${i.name} × ${i.qty}`).join(", ")}{o.sliced && " (ສະໄລ້)"}</div>
        <div style={{ fontSize:14,color:"var(--mute,#6b7280)",marginTop:3,lineHeight:1.5,overflowWrap:"anywhere" }}>{[(late(o)||show!=="open") && shortDay(o.date), ORDER_HOW.find(x => x[0]===o.how)?.[1], o.how!=="pickup" && o.place, o.time, o.name && o.phone, o.note].filter(Boolean).join(" · ")}</div>
      </button>
      <div style={{ display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginTop:10 }}>
        {o.cancelled ? pill("var(--soft,#f3f4f6)","var(--mute,#6b7280)","ຍົກເລີກແລ້ວ") : o.paid ? pill("#dcfce7","#166534",`ຈ່າຍແລ້ວ${o.bill ? ` · ${payInfo(o.bill.payment).lao}${o.bill.bank?` ${o.bill.bank}`:""}` : ""}`) : pill("#fee2e2","#991b1b",!o.doneAt ? "ຍັງບໍ່ຈ່າຍ" : waited(o)>0 ? `ຄ້າງຈ່າຍ ${waited(o)} ມື້` : "ຄ້າງຈ່າຍ")}
        {!o.cancelled && (o.doneAt ? pill("#dcfce7","#166534",`${o.how==="pickup"?"ຮັບແລ້ວ":"ສົ່ງແລ້ວ"} ${shortDay(localDay(o.doneAt))}`) : o.readyAt && pill("#dbeafe","#1e40af","ກຽມແລ້ວ"))}
        <span style={{ display:"flex",gap:8,justifyContent:"flex-end",flex:"1 1 auto" }}>
        {!o.cancelled && !o.paid && <button onClick={()=>onPay(o)} disabled={!canPay} title={canPay?undefined:"ເປີດກະກ່ອນ"} style={oBtn("var(--hi,#f4d03f)","var(--ink,#1a1a2e)",{ opacity:canPay?1:0.5,flex:mode==="phone"?1:"none" })}>ຮັບເງິນ</button>}
        {o.open && <button onClick={()=>step(o)} style={oBtn(o.readyAt?"var(--ok2,#15803d)":"#1d4ed8","#fff",{ flex:mode==="phone"?1:"none" })}>{!o.readyAt ? "ກຽມແລ້ວ" : o.how==="pickup" ? "ລູກຄ້າຮັບແລ້ວ" : "ສົ່ງແລ້ວ"}</button>}
        </span>
      </div>
    </div>
  );

  // ── what is here, what is promised, what to bake ──
  const loaves = loafMenu(menu), nameOf = (id) => loafName(menu.find(m => String(m.id)===id)?.name) || book.orders.flatMap(o => o.items).find(i => i.id===id)?.name || id;
  const ids = [...loaves.map(m => String(m.id)), ...book.touched.filter(id => !loaves.some(m => String(m.id)===id))];
  const rows = ids.map(id => ({ id, name:nameOf(id), ...book.of(id) })), lacking = rows.filter(r => r.short > 0);
  const firstLack = lacking.map(r => r.shortBy).sort()[0];
  const th = { padding:"8px 4px",fontSize:13,fontWeight:700,color:"var(--mute,#6b7280)",textAlign:"center",whiteSpace:"nowrap" }, td = { padding:"6px 4px",textAlign:"center",fontSize:16,fontWeight:700 };
  const rounds = book.bakes.filter(b => !b.doneAt).sort((a,b) => a.date.localeCompare(b.date)), baked = book.bakes.filter(b => b.doneAt).sort((a,b) => Date.parse(b.doneAt)-Date.parse(a.doneAt)).slice(0,3);
  const stock = (<div data-stock style={{ minWidth:0 }}>
    {lacking.length>0 && <div role="status" style={{ background:"#fef2f2",border:"1px solid #fca5a5",color:"#991b1b",borderRadius:"calc(12px * var(--r,1))",padding:12,marginBottom:10 }}>
      <div style={{ fontSize:16,fontWeight:700 }}>ອໍເດີ້ຫຼາຍກວ່າທີ່ມີ</div>
      <div style={{ fontSize:15,margin:"4px 0 10px",lineHeight:1.6 }}>{lacking.map(r => <div key={r.id}>{r.name}: ຂາດ <b>{r.short}</b> ພາຍໃນ {nearDay(r.shortBy) || shortDay(r.shortBy)}</div>)}</div>
      <button onClick={()=>setBake({ start:{ date:firstLack, items:lacking.map(r => ({ id:r.id, name:r.name, price:0, qty:r.short })) } })} style={oBtn("#b91c1c","#fff",{ width:"100%" })}>ວາງແຜນອົບທີ່ຂາດ</button>
    </div>}
    <div style={{ ...oCard,padding:"4px 10px 8px",marginBottom:10 }}>
      <table style={{ width:"100%",borderCollapse:"collapse",fontFamily:"'Noto Sans Lao','Segoe UI',sans-serif" }}>
        <thead><tr><th style={{ ...th,textAlign:"left" }}>ສິນຄ້າ</th><th style={th}>ມີ</th><th style={th}>ອໍເດີ້</th><th style={th}>ຈະອົບ</th><th style={th}>ເຫຼືອ</th></tr></thead>
        <tbody>{rows.map(r => <Fragment key={r.id}>
          <tr data-row={r.id} style={{ borderTop:"1px solid var(--soft,#f3f4f6)" }}>
            <td style={{ padding:"6px 4px 6px 0",fontSize:15,fontWeight:600,lineHeight:1.3 }}>{r.name.replace(/^sourdough\s+(?=\S)/i,"")}</td>
            <td style={{ padding:"4px 2px",textAlign:"center" }}><button aria-label={`count ${r.name}`} onClick={()=>setCount({ id:r.id,name:r.name,qty:r.counted?r.have:0 })} style={oLine({ minWidth:48,padding:"0 6px",fontSize:r.counted?17:13,fontFamily:"inherit",borderColor:r.off?"#f87171":"var(--line2,#d1d5db)",color:r.counted?"var(--ink,#1a1a2e)":"var(--mute,#6b7280)" })}>{r.counted ? r.have : "ນັບ"}</button></td>
            <td style={td}>{r.need||"–"}</td>
            <td style={{ ...td,color:"#1d4ed8" }}>{r.plan?`+${r.plan}`:"–"}</td>
            <td style={{ ...td,fontSize:19,color:r.left<0||r.short?"var(--bad,#dc2626)":r.left>0?"var(--ok2,#15803d)":"var(--mute,#6b7280)" }}>{r.left}</td>
          </tr>
          {r.off && <tr><td colSpan={5} style={{ fontSize:13,color:"var(--bad,#dc2626)",paddingBottom:6 }}>ຂາຍເກີນຈຳນວນທີ່ນັບ — ກົດເລກ ມີ ເພື່ອນັບໃໝ່</td></tr>}
          {r.days.filter(x => x.need||x.plan).length>1 && <tr><td colSpan={5} style={{ fontSize:13,color:"var(--mute,#6b7280)",paddingBottom:6,lineHeight:1.6 }}>{r.days.filter(x => x.need||x.plan).map(x => `${nearDay(x.d)||shortDay(x.d)}: ${[x.need&&`ອໍເດີ້ ${x.need}`, x.plan&&`ອົບ ${x.plan}`].filter(Boolean).join(", ")}, ເຫຼືອ ${x.bal}`).join(" | ")}</td></tr>}
        </Fragment>)}</tbody>
      </table>
      <div style={{ fontSize:13,color:"var(--mute,#6b7280)",lineHeight:1.6,borderTop:"1px solid var(--soft,#f3f4f6)",paddingTop:8 }}>ກົດເລກໃນ ມີ ເພື່ອໃສ່ຈຳນວນທີ່ນັບໄດ້. ຂາຍໜ້າຮ້ານ ແລະ ອໍເດີ້ທີ່ສົ່ງແລ້ວ ຫັກອອກເອງ.</div>
    </div>
    <div style={{ ...oCard,padding:12 }}>
      <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6 }}><span style={{ fontSize:16,fontWeight:700 }}>ຮອບອົບຕໍ່ໄປ</span><button onClick={()=>setBake({})} style={oLine()}>＋ ເພີ່ມຮອບ</button></div>
      {!rounds.length && <div style={{ fontSize:14,color:"var(--mute,#6b7280)",padding:"6px 0" }}>ຍັງບໍ່ມີແຜນ</div>}
      {rounds.map(b => <div key={b.id} data-round style={{ padding:"10px 0",borderTop:"1px solid var(--soft,#f3f4f6)" }}>
        <div style={{ fontSize:15,fontWeight:700,color:b.date<today?"var(--bad,#dc2626)":"inherit" }}>{[nearDay(b.date), shortDay(b.date), b.time].filter(Boolean).join(" · ")}{b.date<today && " — ຍັງບໍ່ໄດ້ກົດ ອົບແລ້ວ"}</div>
        <div style={{ fontSize:15,margin:"3px 0 8px",lineHeight:1.5 }}>{b.items.map(i => `${i.name} × ${i.qty}`).join(", ")}</div>
        <div style={{ display:"flex",gap:8 }}><button onClick={()=>setBake({ round:b })} style={oLine()}>ແກ້ໄຂ</button><button onClick={()=>setBake({ round:b,finish:true })} style={oBtn("var(--ok2,#15803d)","#fff",{ flex:1 })}>ອົບແລ້ວ</button></div>
      </div>)}
      {baked.length>0 && <div style={{ fontSize:13,color:"var(--mute,#6b7280)",borderTop:"1px solid var(--soft,#f3f4f6)",paddingTop:8,lineHeight:1.7 }}>{baked.map(b => <div key={b.id}>ອົບແລ້ວ {fmtDT(b.doneAt)}: {b.items.map(i => `${i.name} × ${i.qty}`).join(", ")}</div>)}</div>}
    </div>
  </div>);

  const orderList = (<div style={{ minWidth:0 }}>
    <div style={{ display:"flex",gap:8,marginBottom:10,flexWrap:"wrap" }}>
      {[["open","ຄ້າງ",open.length],["unpaid","ຍັງບໍ່ຈ່າຍ",unpaid.length],["done","ສຳເລັດ",null]].map(([id,l,n]) => <button key={id} aria-pressed={show===id} onClick={()=>setShow(id)} style={oPick(show===id)}>{l}{n!=null && ` ${n}`}</button>)}
      <input value={q} onChange={e=>setQ(e.target.value)} aria-label="find order" placeholder="🔍 ຊື່, ເບີ, ເລກອໍເດີ້" style={{ ...oField,height:44,flex:"1 1 150px",width:"auto",minWidth:0,fontSize:15 }} />
    </div>
    {show==="open" && !t && owing.length>0 && <button data-owing onClick={()=>setShow("unpaid")} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",width:"100%",minHeight:48,padding:"8px 14px",marginBottom:12,background:"#fef2f2",color:"#991b1b",border:"1px solid #fca5a5",borderRadius:"calc(12px * var(--r,1))",fontSize:15,fontWeight:700,cursor:"pointer",fontFamily:"inherit",textAlign:"left" }}><span>ສົ່ງແລ້ວ ຍັງບໍ່ໄດ້ຮັບເງິນ: {owing.length} ອໍເດີ້</span><span>{formatKip(owed)}</span></button>}
    {groups.map(([d,l]) => { const owe = l.filter(o => !o.paid && !o.cancelled).reduce((a,o) => a+o.total, 0); return (
      <section key={d} data-day={d} style={{ marginBottom:18 }}>
        {d && <div style={{ margin:"4px 2px 8px" }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"baseline",gap:10,flexWrap:"wrap" }}>
            <span style={{ fontSize:17,fontWeight:700,color:d==="late"||d==="owing"?"var(--bad,#dc2626)":"var(--ink,#1a1a2e)" }}>{d==="owing" ? "ສົ່ງແລ້ວ ຍັງບໍ່ໄດ້ຮັບເງິນ" : d==="late" ? "ກາຍວັນທີແລ້ວ" : [nearDay(d), dayLabel(d)].filter(Boolean).join(" · ")}</span>
            <span style={{ fontSize:14,color:"var(--mute,#6b7280)" }}>{l.length} ອໍເດີ້{owe>0 && ` · ຄ້າງຈ່າຍ ${formatKip(owe)}`}</span>
          </div>
          {d!=="owing" && <div data-tally style={{ display:"flex",gap:"4px 14px",flexWrap:"wrap",fontSize:15,marginTop:4,fontFamily:"'Noto Sans Lao','Segoe UI',sans-serif" }}>{tally(l).map(i => <span key={i.name}>{i.name} <b style={{ fontSize:17 }}>{i.qty}</b></span>)}</div>}
        </div>}
        {l.map(card)}
      </section>); })}
    {!list.length && <div style={{ ...oCard,padding:28,textAlign:"center",fontSize:15,color:"var(--mute,#6b7280)" }}>{t ? "ບໍ່ພົບອໍເດີ້" : show==="open" ? "ບໍ່ມີອໍເດີ້ຄ້າງ — ກົດ ＋ ອໍເດີ້ໃໝ່ ເພື່ອເລີ່ມ" : show==="unpaid" ? "ຈ່າຍຄົບທຸກອໍເດີ້ແລ້ວ" : "ຍັງບໍ່ມີ"}</div>}
  </div>);

  const cur = form && form!=="new" ? book.orders.find(o => o.id===form) : null;
  const unlock = async (pin) => { setPinBusy(true); setPinErr(""); const x = await api.unlock(pin); setPinBusy(false); if (!x.ok) setPinErr(whyText(x)); };
  return (
    <div data-orders style={{ display:"flex",flexDirection:"column",width:"100%",...(mode==="phone"?{ minHeight:"100%" }:{ height:"100vh",overflow:"hidden" }),fontFamily:"var(--font,'Noto Sans Lao','Segoe UI',sans-serif)",background:"var(--page,#f0ece4)",color:"var(--ink,#1a1a2e)" }}>
      <div style={{ padding:"10px 10px 8px",background:"var(--bar,#1a1a2e)",display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",flexShrink:0 }}>
        {tabs}
        {api.ready && !wide && <div style={{ display:"flex",gap:6,flex:1 }}>{[["list","ລາຍການ"],["stock",`ມີ ແລະ ແຜນອົບ${lacking.length?" !":""}`]].map(([id,l]) => <button key={id} aria-pressed={part===id} onClick={()=>setPart(id)} style={oBtn(part===id?"var(--hi,#f4d03f)":"rgba(255,255,255,0.14)",part===id?"var(--ink,#1a1a2e)":lacking.length&&id==="stock"?"#fecaca":"#f3f4f6",{ flex:1,padding:"0 8px" })}>{l}</button>)}</div>}
        {api.ready && <button onClick={()=>setForm("new")} style={oBtn("var(--ok2,#15803d)","#fff",{ minHeight:48,marginLeft:wide?"auto":0,flex:mode==="phone"?"1 1 100%":"none",fontSize:15 })}>＋ ອໍເດີ້ໃໝ່</button>}
      </div>
      {!api.ready ? <div style={{ flex:1,overflowY:"auto",background:"var(--bar,#1a1a2e)",display:"flex",justifyContent:"center",alignItems:"center",padding:16 }}>
        <div style={{ width:"100%",maxWidth:320 }}>{api.person ? <PinPad title={api.person} sub="ໃສ່ PIN ຄັ້ງດຽວໃນເຄື່ອງນີ້ ເພື່ອເປີດອໍເດີ້ລູກຄ້າ" error={pinErr} busy={pinBusy} onDone={unlock} /> : <div style={{ color:"#fff",textAlign:"center",fontSize:15 }}>ເຂົ້າລະບົບດ້ວຍຊື່ຂອງທ່ານກ່ອນ</div>}</div>
      </div> : <>
        {(api.why || api.waiting>0) && <div role="status" style={{ padding:"8px 14px",background:"#fffbeb",color:"#92400e",fontSize:14,fontWeight:600,flexShrink:0 }}>{api.why ? "ຕິດຕໍ່ລະບົບບໍ່ໄດ້" : "ກຳລັງສົ່ງ..."}{api.waiting>0 && ` — ${api.waiting} ການປ່ຽນແປງເກັບໄວ້ໃນເຄື່ອງນີ້ ຈະສົ່ງເອງ`}</div>}
        <div style={{ flex:1,minHeight:0,overflowY:"auto",padding:12 }}>
          {wide ? <div style={{ display:"grid",gridTemplateColumns:"minmax(0,1fr) 400px",gap:16,alignItems:"start",maxWidth:1400,margin:"0 auto" }}>{orderList}{stock}</div> : part==="list" ? orderList : stock}
        </div>
      </>}
      {form && (form==="new" || cur) && <OrderForm key={form} order={cur} docs={api.docs} sales={sales} menu={menu} onClose={()=>setForm(null)} onCancelOrder={()=>cancel(cur)}
        onSave={(p)=>{ if (api.save(cur ? cur.id : `o${genId()}${genId()}`, "order", cur ? p : { ...p, at:now() })) setForm(null); }}
        onStep={(p)=>{ api.save(cur.id, "order", p); setForm(null); }} onLink={(s)=>{ api.save(cur.id, "order", { saleId:s.id }); setForm(null); }} />}
      {bake && <BakeForm {...bake} menu={menu} book={book} onClose={()=>setBake(null)}
        onDelete={()=>{ if (!window.confirm("ລຶບແຜນອົບນີ້?")) return; api.save(bake.round.id, "bake", { deleted:true }); setBake(null); }}
        onSave={(p)=>{ api.save(bake.round ? bake.round.id : `b${genId()}${genId()}`, "bake", bake.finish ? { items:p.items, doneAt:now() } : p); setBake(null); }} />}
      {count && <OrderSheet title={`ນັບ ${count.name}`} max={380} onClose={()=>setCount(null)} foot={<button onClick={()=>{ api.save(`count-${count.id}`, "count", { itemId:count.id, qty:count.qty, at:now() }); setCount(null); }} style={oBtn("var(--ok2,#15803d)","#fff",{ flex:1,minHeight:50,fontSize:16 })}>ບັນທຶກ {count.qty}</button>}>
        <div style={{ fontSize:15,lineHeight:1.6,marginBottom:14 }}>ນັບທຸກກ້ອນທີ່ຢູ່ໃນຮ້ານຕອນນີ້ ລວມທັງກ້ອນທີ່ຈອງແລ້ວແຕ່ຍັງບໍ່ໄດ້ສົ່ງ.</div>
        <div style={{ textAlign:"center" }}><Stepper name="count" qty={count.qty} onChange={qty=>setCount({ ...count, qty })} /></div>
      </OrderSheet>}
    </div>
  );
}

export default function App() {
  const [look, setLookRaw] = useState(() => { const v = stor.get("look", "classic"); return LOOKS.some(l => l.id===v) ? v : "classic"; });
  const setLook = (v) => { stor.set("look", v); setLookRaw(v); };
  useLayoutEffect(() => { applyLook(look); }, [look]);
  lookNow = look;   // before the screens below are drawn
  return <Look.Provider value={{ look, setLook }}><PosApp /></Look.Provider>;
}
function PosApp() {
  // Restore the saved login session so a refresh / accidental reload does NOT
  // log the user out. Stays logged in until they explicitly tap the 🔓 logout.
  // A plain role name is a login from before personal PINs; it keeps working until
  // the owner switches every device over.
  const [session,setSession]=useState(()=>{ const x=stor.get("session",null); return typeof x==="string"&&ROLES[x]?{role:x,legacy:true}:x&&ROLES[x.role]&&x.id?x:null; });
  const role=session?.role||null;
  const who=session?.name||ROLES[role]?.label||"—";       // saved on bills and shifts
  const byWho=session?.name?` · ໂດຍ ${session.name}`:"";   // added to cancel and closing notes
  const [loginInfo,setLoginInfo]=useState(()=>stor.get("loginInfo",null));
  const [switching,setSwitching]=useState(false);
  const [askOwner,setAskOwner]=useState(false);
  const refreshLogin=useCallback(async()=>{
    const x=await posRpc("pos_login_info"); if(!Array.isArray(x.people)) return;
    setLoginInfo(x); stor.set("loginInfo",x);
    const pins=stor.get("offlinePins",{}), keep=Object.fromEntries(Object.entries(pins).filter(([id])=>x.people.some(p=>p.id===id&&p.ready)));
    if(Object.keys(keep).length!==Object.keys(pins).length) stor.set("offlinePins",keep);
  },[]);
  useEffect(()=>{ refreshLogin(); const id=setInterval(refreshLogin,5*60*1000);
    const f=()=>{ if(document.visibilityState==="visible") refreshLogin(); }; document.addEventListener("visibilitychange",f);
    return ()=>{ clearInterval(id); document.removeEventListener("visibilitychange",f); }; },[refreshLogin]);
  const [view,setView]=useState("pos");
  // Managers can enter expenses but money figures stay hidden until they unlock
  // with the owner PIN. Display-only — nothing about the underlying records changes.
  const [numLock,setNumLock]=useState(true);
  const moneyMasked = role!=="owner" && numLock;
  const toggleNumbers=()=>{
    if(!numLock){ setNumLock(true); return; }              // re-hide needs no PIN
    setAskOwner(true);
  };
  // Re-hide whenever the user signs out, so the next person starts locked.
  useEffect(()=>{ setNumLock(true); },[role,session?.id]);
  const [menu,setMenu]=useState(()=>stor.get("menu",INITIAL_MENU));
  const [categories,setCategories]=useState(()=>stor.get("categories",INITIAL_CATEGORIES));
  const [addons,setAddons]=useState(()=>stor.get("addons",DEFAULT_ADDONS));
  const [sales,setSales]=useState(()=>stor.get("sales",[]));
  const orders=useOrders(session,sales);
  const [shifts,setShifts]=useState(()=>stor.get("shifts",[]));
  const [expenses,setExpenses]=useState(()=>stor.get("expenses",[]));
  const [staff,setStaff]=useState(()=>stor.get("staff",[]));
  const [attendance,setAttendance]=useState(()=>stor.get("attendance",[]));
  const [staffCfg,setStaffCfg]=useState(()=>stor.get("staffCfg",STAFF_CFG_DEFAULT));
  const [recipes,setRecipes]=useState(()=>stor.get("recipes",[]));
  const [production,setProduction]=useState(()=>stor.get("production",[]));
  const [costCfg,setCostCfg]=useState(()=>stor.get("costCfg",COST_CFG_DEFAULT));
  const [feeCfg,setFeeCfg]=useState(()=>stor.get("feeCfg",FEE_CFG_DEFAULT));
  const [qrImage,setQrImage]=useState(()=>stor.get("qrImage",""));
  const [shopInfo,setShopInfo]=useState(()=>stor.get("shopInfo",DEFAULT_SHOP_INFO));
  const [parkedOrders,setParkedOrders]=useState(()=>stor.get("parked",[]));
  // True only while our local menu is provably the SAME copy the cloud holds (same
  // timestamp). The photo repair rewrites and re-uploads the menu, so it must never
  // run on a device holding a stale copy — that would overwrite newer prices edited
  // on the main tablet. Anything less strict than "timestamps match" risks that.
  const [menuInSync,setMenuInSync]=useState(false);
  const [shiftModal,setShiftModal]=useState(null);
  // Cross-device "new sale" alert: track every sale id we've already seen so a sale
  // rung up on ANOTHER device pops an alert here (on-screen + sound + OS notification).
  const seenSaleIds = useRef(null);       // Set, lazily seeded on the first sync
  const [saleAlert,setSaleAlert] = useState(null); // { text } | null
  const notifySale = (r) => {
    if (!stor.get("alertOn", true)) return;
    const netv = r.items.reduce((a,it)=>a+itemPrice(it)*it.qty,0) - (r.discount||0);
    const text = `${formatKip(netv)}${r.cashier?` · ${r.cashier}`:""}`;
    setSaleAlert({ text, t: Date.now() });
    playSaleSound();
    // Two systems can announce the same sale: this one (spotted by the sync poll)
    // and Web Push (sent by the other device). Raise an OS notification here only
    // when push is off on this device, otherwise the phone buzzes twice per sale.
    // The on-screen toast and the chime always run — they don't duplicate a push.
    try {
      if (!stor.get("pushOn", false) && "Notification" in window && Notification.permission === "granted") {
        const n = saleNotice(r);
        new Notification(n.title, { body: n.body, tag: r.id });
      }
    } catch {}
  };
  const [layoutMode,setLayoutMode]=useState(()=>stor.get("layoutMode","auto"));
  const vp = useWindowSize();
  const autoMode = vp.isMobile ? "phone" : vp.isTablet ? "tablet" : "desktop";
  const mode = layoutMode === "auto" ? autoMode : layoutMode;
  const switchMode = (m) => { setLayoutMode(m); stor.set("layoutMode", m); };

  // The NEWEST unclosed shift, not the first one in the array. Array order is
  // sync-arrival order, so .find() let two devices pick different shifts when
  // more than one was left open — bills then landed on a days-old shift.
  const openShifts=shifts.filter(s=>!s.closedAt&&!s.deleted)
    .sort((a,b)=>(Date.parse(b.openedAt)||0)-(Date.parse(a.openedAt)||0));
  const currentShift=openShifts[0];
  const lastClosed=shifts.filter(s=>s.closedAt&&!s.deleted).reduce((a,s)=>!a||Date.parse(s.closedAt)>Date.parse(a.closedAt)?s:a,null);

  // ── Settings cloud sync (menu, categories, add-ons, shop info) ──
  // These were local-only before, so editing the menu on one device never
  // reached the others. Now each save is stamped with a timestamp and pushed to
  // the cloud `settings` table; the poll below pulls any newer cloud version.
  // Mark a setting as "uploaded / not yet uploaded" so the poll can retry a push that
  // failed (offline, or a slow oversized payload). Without this a failed upload was
  // invisible: the local timestamp was already the newest, so nothing ever re-sent it
  // and the other devices stayed on the old menu forever.
  const markSettingPending = (key, pending) => {
    const p = stor.get("pendingSettings", []);
    if (pending) { if (!p.includes(key)) stor.set("pendingSettings", [...p, key]); }
    else if (p.includes(key)) stor.set("pendingSettings", p.filter(k => k !== key));
  };
  // Returns false if the value couldn't even be stored locally (quota) — the caller
  // warns instead of pretending the edit was saved.
  const pushSetting = (key, value, force) => {
    const ts = new Date().toISOString();
    // The cloud version this edit was built on. Read it BEFORE stamping the new
    // one, or the guard has nothing to compare against.
    const baseTs = stor.get(key + "Ts", null);
    if (!stor.set(key, value)) return false;
    stor.set(key + "Ts", ts);
    markSettingPending(key, true);
    syncSetting(key, value, ts, force ? null : baseTs).then(r => {
      markSettingPending(key, r !== true);
      if (r === "stale") {
        // Someone else changed this while our copy was behind. Put the timestamp
        // back so the next poll pulls theirs instead of us clobbering it.
        stor.set(key + "Ts", baseTs || "1970-01-01T00:00:00.000Z");
        markSettingPending(key, false);
        alert("⚠️ ບໍ່ໄດ້ບັນທຶກ — ເຄື່ອງອື່ນແກ້ໄຂກ່ອນແລ້ວ.\nແອັບຈະດຶງສະບັບໃໝ່ລົງມາ ແລ້ວລອງແກ້ໃໝ່.\n\nNot saved — another device edited this first.\nThe newer copy is being pulled down; make your change again after it arrives.");
      }
    }).catch(() => {});
    return true;
  };
  const setMenuSync       = (v) => { setMenu(v);       return pushSetting("menu", v); };
  const setCategoriesSync = (v) => { setCategories(v); return pushSetting("categories", v); };
  const setAddonsSync     = (v) => { setAddons(v);     return pushSetting("addons", v); };
  const setShopInfoSync   = (v) => { setShopInfo(v);   return pushSetting("shopInfo", v); };
  // Manual "Push to all devices" — stamps the current menu/categories/add-ons/
  // shop info as newest and uploads them, so every other device pulls this copy.
  const pushAllSettings = () => {
    pushSetting("menu", menu, true);
    pushSetting("categories", categories, true);
    pushSetting("addons", addons, true);
    pushSetting("shopInfo", shopInfo, true);
    pushSetting("feeCfg", feeCfg, true);
  };

  // Auto-save parked
  useEffect(() => { stor.set("parked", parkedOrders); }, [parkedOrders]);

  // One-time cleanup: older builds copied each menu item's base64 photo into every
  // bill, bloating rows to hundreds of KB and breaking sync/history loading. Strip
  // those photos out of any locally-stored bills on load (the cloud is cleaned too).
  useEffect(() => {
    const cur = stor.get("sales", []);
    let changed = false;
    const lean = cur.map(o => {
      if (!(o.items && o.items.some(i => i && i.image))) return o;
      changed = true;
      return { ...o, items: o.items.map(({ image, ...i }) => i) };
    });
    if (changed) { stor.set("sales", lean); setSales(lean); }
  }, []); // run once on mount

  // Persist login session (null on logout) so reloads keep the user signed in.
  useEffect(() => { stor.set("session", session?.legacy ? session.role : session); }, [session]);

  // Auto-dismiss the on-screen "new sale" alert after a few seconds.
  useEffect(() => { if (!saleAlert) return; const id = setTimeout(() => setSaleAlert(null), 7000); return () => clearTimeout(id); }, [saleAlert]);

  // If closed-app push was enabled on this device, refresh the subscription on load
  // (subscriptions can rotate/expire).
  useEffect(() => { if (stor.get("pushOn", false)) ensurePush(getDeviceId(), deviceLabel()); }, []);

  // One-time repair for menus saved by older builds, which stored the raw camera
  // photo (one was 1.3MB; the whole menu blob reached 7MB). That overflowed
  // localStorage — so menu/price edits failed to save and silently reverted — and
  // made every device re-download megabytes on each poll. Recompress anything
  // oversized and push the slim copy once.
  //   Gated on menuInSync so we never push a stale local menu over a newer cloud
  //   one: the push stamps a fresh timestamp, which would win and lose real edits.
  //   Only push when a photo really gets smaller. A detailed photo can stay over the
  //   limit however often it is redone, and every device that opened the app then
  //   saved the unchanged menu again: everyone re-downloaded it, and a price edit
  //   made meanwhile on another device was refused as out of date.
  const compacted = useRef(false);
  useEffect(() => {
    if (compacted.current || !role || !menuInSync) return;
    const OVERSIZED = 90000; // chars of base64; a 400px JPEG from shrinkImage is ~20-30k
    const big = menu.filter(m => m.image && m.image.length > OVERSIZED);
    if (!big.length) return;
    compacted.current = true;
    (async () => {
      const shrunk = new Map();
      for (const m of big) { const s = await shrinkImage(m.image); if (s.length < m.image.length * 0.9) shrunk.set(m.image, s); }
      if (!shrunk.size) return;
      // Start from the menu as it is now, in case it was edited while the photos were redone.
      setMenuSync(stor.get("menu", menu).map(m => shrunk.has(m.image) ? { ...m, image: shrunk.get(m.image) } : m));
    })();
  }, [menu, role, menuInSync]);

  // Cloud sync — INCREMENTAL to keep egress tiny (the old code re-downloaded the
  // whole sales table every 10s per device, which blew past Supabase's free 5GB
  // egress quota and got the project blocked). Now each poll only downloads rows
  // whose updated_at changed since our saved cursor, so steady-state polls transfer
  // almost nothing. A fresh device (cursor = epoch) still gets everything once.
  //   • cloud change wins for a matching id,
  //   • local-only rows are KEPT (never dropped) — no data loss,
  //   • rows created before the dataPurgedAt marker (Reset Test Data) are dropped,
  //   • failed uploads (made while offline) are retried from a pending list.
  useEffect(() => {
    if (!role) return; // only when logged in
    let cancelled = false;
    let pollN = 0;
    const EPOCH = "1970-01-01T00:00:00.000Z";
    const OVERLAP = 2 * 60 * 1000; // re-scan a 2-min window to absorb device clock skew
    const mergeChanges = (prev, changed, tsField, purgeMs) => {
      const map = new Map(prev.map(r => [r.id, r]));
      changed.forEach(r => map.set(r.id, r)); // cloud change wins for this id
      let arr = Array.from(map.values());
      if (purgeMs) arr = arr.filter(r => new Date(r[tsField]).getTime() >= purgeMs); // drop reset rows
      return arr;
    };
    const SETTING_KEYS = { menu: setMenu, categories: setCategories, addons: setAddons, shopInfo: setShopInfo, staffCfg: setStaffCfg, costCfg: setCostCfg, feeCfg: setFeeCfg };
    // Two-step settings sync: read the tiny timestamp list first, then download only
    // the keys that actually changed. (The menu blob holds the photos and can be
    // megabytes — pulling it every 30s on every device was slow and burned egress.)
    const syncSettings = async (meta) => {
      const stale = Object.keys(SETTING_KEYS).filter(k => {
        if (!meta[k]) return false;
        const localTs = stor.get(k + "Ts", null);
        return !localTs || new Date(meta[k]) > new Date(localTs);
      });
      if (stale.length) {
        const vals = await fetchSettingValues(stale);
        if (cancelled || !vals) return;
        stale.forEach(k => {
          const c = vals[k];
          if (!c) return;
          if (!stor.set(k, c.value)) return; // out of room — keep the old value rather than half-applying
          stor.set(k + "Ts", c.updatedAt);
          SETTING_KEYS[k](c.value);
        });
      }
      // Re-send anything whose upload failed earlier (writes are egress-free).
      const pend = stor.get("pendingSettings", []);
      for (const k of pend) {
        if (cancelled) return;
        const v = stor.get(k, null), ts = stor.get(k + "Ts", null);
        if (v == null || !ts) { markSettingPending(k, false); continue; }
        // Guard the retry too: our own stamp is the base here, so a cloud row that
        // moved on after we edited belongs to a later edit and must not be undone.
        const r = await syncSetting(k, v, ts, ts);
        if (r === true) markSettingPending(k, false);
        else if (r === "stale") { stor.set(k + "Ts", "1970-01-01T00:00:00.000Z"); markSettingPending(k, false); }
      }
    };
    // Retry rows that failed to upload (e.g. made while offline). Writes don't count
    // against egress, so this is cheap.
    const retryPending = async (listKey, dataKey, pusher) => {
      const pend = stor.get(listKey, []);
      if (!pend.length) return;
      const cur = stor.get(dataKey, []);
      for (const id of pend) {
        if (cancelled) return;
        const o = cur.find(x => x.id === id);
        if (!o) { stor.set(listKey, stor.get(listKey, []).filter(x => x !== id)); continue; }
        const ok = await pusher(o);
        if (ok) stor.set(listKey, stor.get(listKey, []).filter(x => x !== id));
      }
    };
    const sync = async () => {
      // Every session's first poll, and every ~5 min, do a FULL reconcile (fetch
      // from epoch) so any device that drifted out of sync converges back to the
      // complete cloud set. Between those, fetch only changes since the cursor.
      // Timed off the CLOCK, not the poll count: syncs also fire whenever the app
      // is brought back to the front, and counting polls would have turned a busy
      // morning of opening and closing the app into a reconcile every few seconds.
      pollN += 1;
      const nowT = Date.now();
      const reconcileDue = (pollN === 1) || (nowT - lastReconcile >= 5 * 60 * 1000);
      if (reconcileDue) lastReconcile = nowT;
      // A reconcile only needs to find rows one side is missing, so ask for ids
      // (a few kB) and re-read whole rows ONLY for a table that is actually out of
      // step. Re-downloading every table in full on a timer was ~700kB a go, per
      // device, every 5 minutes — by far the largest thing this app transfers.
      const RECON = [
        ["sales",      "sales"],      ["shifts",     "shifts"],
        ["expenses",   "expenses"],   ["staff",      "staff"],
        ["attendance", "attendance"], ["recipes",    "recipes"],
        ["production", "production"],
      ];
      const cloudIds = {}, needFull = {};
      if (reconcileDue) {
        const lists = await Promise.all(RECON.map(([t]) => fetchRowIds(t)));
        if (cancelled) return;
        RECON.forEach(([t, key], i) => {
          const ids = lists[i];
          if (!ids) return;                       // fetch failed — leave it for next time
          cloudIds[t] = new Set(ids);
          const local = new Set(stor.get(key, []).map(r => r.id));
          needFull[t] = ids.some(id => !local.has(id));   // cloud has something we lack
        });
      }
      const since = (t, cursorKey) => (reconcileDue && needFull[t]) ? EPOCH
        : new Date(Date.parse(stor.get(cursorKey, EPOCH)) - OVERLAP).toISOString();
      const fullReconcile = reconcileDue;         // still drives the convergence push
      const salesSince  = since("sales","salesCursor");
      const shiftsSince = since("shifts","shiftsCursor");
      const expSince    = since("expenses","expensesCursor");
      const stfSince    = since("staff","staffCursor");
      const attSince    = since("attendance","attendanceCursor");
      const recSince    = since("recipes","recipesCursor");
      const prdSince    = since("production","productionCursor");
      const [cs, cf, ce, cst, cat, crc, cpr, cmeta] = await Promise.all([fetchSalesSince(salesSince), fetchShiftsSince(shiftsSince), fetchExpensesSince(expSince), fetchStaffSince(stfSince), fetchAttendanceSince(attSince), fetchRecipesSince(recSince), fetchProductionSince(prdSince), fetchSettingsMeta()]);
      if (cancelled) return;
      let purgedAt = stor.get("dataPurgedAt", null);
      // dataPurgedAt is a tiny value, but it still only needs fetching when it moves.
      if (cmeta && cmeta.dataPurgedAt && cmeta.dataPurgedAt !== stor.get("dataPurgedAtTs", null)) {
        const dp = await fetchSettingValues(["dataPurgedAt"]);
        if (cancelled) return;
        if (dp && dp.dataPurgedAt) { purgedAt = dp.dataPurgedAt.value; stor.set("dataPurgedAt", purgedAt); stor.set("dataPurgedAtTs", cmeta.dataPurgedAt); }
      }
      const purgeMs = purgedAt ? new Date(purgedAt).getTime() : 0;
      if (cs) {
        // Alert for sales that just arrived from ANOTHER device. Skip the very first
        // sync (seeds the "seen" set from all current rows so history doesn't alert).
        if (seenSaleIds.current === null) {
          seenSaleIds.current = new Set([...stor.get("sales", []).map(s => s.id), ...cs.rows.map(r => r.id)]);
        } else {
          const nowMs = Date.now();
          cs.rows.forEach(r => {
            if (seenSaleIds.current.has(r.id)) return;
            seenSaleIds.current.add(r.id);
            if (r.voided || r.deleted) return;
            const age = nowMs - new Date(r.date).getTime();
            if (age >= 0 && age < 5 * 60 * 1000) notifySale(r); // a fresh sale from elsewhere
          });
        }
        const merged = mergeChanges(stor.get("sales", []), cs.rows, "date", purgeMs);
        stor.set("sales", merged); setSales(merged);
        if (cs.cursor) stor.set("salesCursor", cs.cursor);
        // On a full reconcile we have the COMPLETE cloud set, so push up any local
        // sale that isn't in the cloud yet (writes are egress-free). This is what
        // makes every device's records converge — no bill stays stuck on one device.
        if (fullReconcile && cloudIds.sales) { merged.forEach(o => { if (!cloudIds.sales.has(o.id)) syncOrder(o); }); }
      }
      if (cf) {
        const merged = mergeChanges(stor.get("shifts", []), cf.rows, "openedAt", purgeMs);
        stor.set("shifts", merged); setShifts(merged);
        if (cf.cursor) stor.set("shiftsCursor", cf.cursor);
        if (fullReconcile && cloudIds.shifts) { merged.forEach(o => { if (!cloudIds.shifts.has(o.id)) syncShift(o); }); }
      }
      if (ce) {
        // Expenses have no purge marker of their own — the Reset wipes them via
        // wipeAllCloudData, so an empty cloud plus a cleared local list is enough.
        // A change made here that has not reached the cloud yet is newer than the cloud's copy.
        const unsent = new Set(stor.get("pendingExpenses", []));
        const merged = mergeChanges(stor.get("expenses", []), ce.rows.filter(x => !unsent.has(x.id)), null, 0);
        stor.set("expenses", merged); setExpenses(merged);
        if (ce.cursor) stor.set("expensesCursor", ce.cursor);
        if (fullReconcile && cloudIds.expenses) { merged.forEach(e => { if (!cloudIds.expenses.has(e.id)) syncExpense(e); }); }
      }
      if (cst) {
        const merged = mergeChanges(stor.get("staff", []), cst.rows, null, 0);
        stor.set("staff", merged); setStaff(merged);
        if (cst.cursor) stor.set("staffCursor", cst.cursor);
        if (fullReconcile && cloudIds.staff) { merged.forEach(s => { if (!cloudIds.staff.has(s.id)) syncStaff(s); }); }
      }
      if (cat) {
        const merged = mergeChanges(stor.get("attendance", []), cat.rows, null, 0);
        stor.set("attendance", merged); setAttendance(merged);
        if (cat.cursor) stor.set("attendanceCursor", cat.cursor);
        if (fullReconcile && cloudIds.attendance) { merged.forEach(a => { if (!cloudIds.attendance.has(a.id)) syncAttendance(a); }); }
      }
      if (crc) {
        const merged = mergeChanges(stor.get("recipes", []), crc.rows, null, 0);
        stor.set("recipes", merged); setRecipes(merged);
        if (crc.cursor) stor.set("recipesCursor", crc.cursor);
        if (fullReconcile && cloudIds.recipes) { merged.forEach(r => { if (!cloudIds.recipes.has(r.id)) syncRecipe(r); }); }
      }
      if (cpr) {
        const merged = mergeChanges(stor.get("production", []), cpr.rows, null, 0);
        stor.set("production", merged); setProduction(merged);
        if (cpr.cursor) stor.set("productionCursor", cpr.cursor);
        if (fullReconcile && cloudIds.production) { merged.forEach(r => { if (!cloudIds.production.has(r.id)) syncProduction(r); }); }
      }
      if (cmeta) {
        await syncSettings(cmeta);
        // Compare instants, not strings: our own pushes store a client ISO stamp
        // while the cloud echoes Postgres' formatting of the same moment.
        const lts = stor.get("menuTs", null);
        if (!cancelled) setMenuInSync(!!cmeta.menu && !!lts && new Date(lts).getTime() === new Date(cmeta.menu).getTime());
      }
      retryPending("pendingSales", "sales", syncOrder);
      retryPending("pendingShifts", "shifts", syncShift);
      retryPending("pendingExpenses", "expenses", syncExpense);
      retryPending("pendingStaff", "staff", syncStaff);
      retryPending("pendingAttendance", "attendance", syncAttendance);
      retryPending("pendingRecipes", "recipes", syncRecipe);
      retryPending("pendingProduction", "production", syncProduction);
    };
    // One run at a time, and never twice within a few seconds -- focus, visibility
    // and online can all fire together when a laptop wakes.
    let running = false, lastRun = 0, lastReconcile = 0;
    const runSync = async (why) => {
      if (running || cancelled) return;
      if (why !== "timer" && Date.now() - lastRun < 3000) return;
      running = true;
      try { await sync(); } finally { running = false; lastRun = Date.now(); }
    };
    runSync("login"); // immediate on login
    const id = setInterval(() => runSync("timer"), 30000); // every 30s (was 10s — big egress cut)
    // Background tabs get their timers throttled to a minute or worse, and iOS
    // freezes them completely, so the timer alone is not enough: pull again the
    // instant the app is brought back, and whenever the network returns.
    const onWake = () => { if (!document.hidden) runSync("wake"); };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);
    return () => {
      cancelled = true; clearInterval(id);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [role]);

  // Old-style logins end once the owner switches over, and a person who was removed is
  // signed out. Never in the middle of an order or a shift count.
  const loginOver = !!session && !!loginInfo && (session.legacy ? loginInfo.enforce : !loginInfo.people.some(p=>p.id===session.id&&p.ready));
  useEffect(()=>{ if(!loginOver) return;
    const f=()=>{ if(!(stor.get("orderDraft",{cart:[]}).cart||[]).length && !shiftModal){ setSession(null); setView("pos"); } };
    f(); const id=setInterval(f,5000); return ()=>clearInterval(id); },[loginOver,shiftModal]);
  useEffect(()=>{ const p=session?.id&&loginInfo?.people?.find(x=>x.id===session.id); if(p&&(p.role!==session.role||p.name!==session.name)) setSession({ id:p.id,name:p.name,role:p.role }); },[loginInfo,session]);
  const loggedIn=(x)=>{
    // The list on this device may be older than this login; without the name in it,
    // the check above would sign the person straight out again.
    setLoginInfo(i=>i&&!i.people.some(p=>p.id===x.id&&p.ready)?{ ...i,people:[...i.people.filter(p=>p.id!==x.id),{ id:x.id,name:x.name,role:x.role,ready:true }] }:i);
    setSession({ id:x.id,name:x.name,role:x.role }); setSwitching(false); if(!NAV.find(n=>n.id===view)?.roles.includes(x.role)) setView("pos"); };
  const logout=()=>{ setSession(null); setSwitching(false); setView("pos"); };
  // Push to cloud and track failures in a pending list so the sync loop can retry
  // them (covers sales/shifts made while offline). Writes don't count toward egress.
  const markPending=(listKey,id,ok)=>{ const p=stor.get(listKey,[]); if(ok){stor.set(listKey,p.filter(x=>x!==id));} else if(!p.includes(id)){stor.set(listKey,[...p,id]);} };
  const pushOrder=(o)=>{ syncOrder(o).then(ok=>markPending("pendingSales",o.id,ok)).catch(()=>markPending("pendingSales",o.id,false)); };
  const pushShift=(s)=>{ syncShift(s).then(ok=>markPending("pendingShifts",s.id,ok)).catch(()=>markPending("pendingShifts",s.id,false)); };
  const pushExpense=(e)=>{ markPending("pendingExpenses",e.id,false); syncExpense(e).then(ok=>markPending("pendingExpenses",e.id,ok)).catch(()=>markPending("pendingExpenses",e.id,false)); };
  const addExpense=(e)=>{ const u=[...expenses,e]; setExpenses(u); stor.set("expenses",u); pushExpense(e); };
  const editExpense=(e)=>{ const u=expenses.map(x=>x.id===e.id?e:x); setExpenses(u); stor.set("expenses",u); pushExpense(e); };
  // Cash leaving the till. It is an expense row like any other, plus the shift it
  // must be deducted from at closing.
  const addCashMove=(row)=>{ if(!currentShift)return; addExpense({ ...row, shiftId: currentShift.id }); };
  // Soft delete: keep a tombstone so the removal reaches the other devices.
  const deleteExpense=(id)=>{ const row=expenses.find(x=>x.id===id); if(!row)return; const t={...row,deleted:true}; const u=expenses.map(x=>x.id===id?t:x); setExpenses(u); stor.set("expenses",u); pushExpense(t); };

  // ── Staff & attendance ──
  const pushStaff=(s)=>{ syncStaff(s).then(ok=>markPending("pendingStaff",s.id,ok)).catch(()=>markPending("pendingStaff",s.id,false)); };
  const pushAtt=(a)=>{ syncAttendance(a).then(ok=>markPending("pendingAttendance",a.id,ok)).catch(()=>markPending("pendingAttendance",a.id,false)); };
  const saveStaffMember=(s)=>{ const u=staff.some(x=>x.id===s.id)?staff.map(x=>x.id===s.id?s:x):[...staff,s]; setStaff(u); stor.set("staff",u); pushStaff(s); };
  const deleteStaffMember=(id)=>{ const row=staff.find(x=>x.id===id); if(!row)return; const t={...row,deleted:true}; const u=staff.map(x=>x.id===id?t:x); setStaff(u); stor.set("staff",u); pushStaff(t); };
  // status===null means "present" — the exception row is tombstoned rather than
  // dropped, so clearing it on one device also clears it on the others.
  const setAttendanceEntry=(staffId,date,status,reason,extra)=>{
    const id=`${staffId}_${date}`;
    const prev=attendance.find(a=>a.id===id);
    // Hours and overtime belong to the status they were typed under: changing it starts
    // clean, otherwise an overtime amount would stay in the wage without being shown.
    const same=prev&&!prev.deleted&&prev.status===status;
    const keep=(k)=>extra&&k in extra?extra[k]:(same?prev[k]??null:null);
    const row={ id, staffId, date, status:status||(prev?prev.status:"absent"), reason:reason||"", hours:keep("hours"), timeIn:keep("timeIn"), timeOut:keep("timeOut"),
      otHours:keep("otHours"), otAmount:keep("otAmount"), deleted:!status };
    const u=prev?attendance.map(a=>a.id===id?row:a):[...attendance,row];
    setAttendance(u); stor.set("attendance",u); pushAtt(row);
  };
  const saveStaffCfg=(c)=>{ setStaffCfg(c); pushSetting("staffCfg",c); };
  const pushRecipe=(r)=>{ syncRecipe(r).then(ok=>markPending("pendingRecipes",r.id,ok)).catch(()=>markPending("pendingRecipes",r.id,false)); };
  const saveRecipe=(r)=>{ const u=recipes.some(x=>x.id===r.id)?recipes.map(x=>x.id===r.id?r:x):[...recipes,r]; setRecipes(u); stor.set("recipes",u); pushRecipe(r); };
  const deleteRecipe=(id)=>{ const row=recipes.find(x=>x.id===id); if(!row)return; const t={...row,deleted:true}; const u=recipes.map(x=>x.id===id?t:x); setRecipes(u); stor.set("recipes",u); pushRecipe(t); };
  const saveCostCfg=(c)=>{ setCostCfg(c); pushSetting("costCfg",c); };
  const saveFeeCfg=(c)=>{ setFeeCfg(c); pushSetting("feeCfg",c); };
  const pushProduction=(r)=>{ syncProduction(r).then(ok=>markPending("pendingProduction",r.id,ok)).catch(()=>markPending("pendingProduction",r.id,false)); };
  const saveProduction=(r)=>{ const u=production.some(x=>x.id===r.id)?production.map(x=>x.id===r.id?r:x):[...production,r]; setProduction(u); stor.set("production",u); pushProduction(r); };
  // The ONLY place staff data touches the books: one expense row per month, with a
  // fixed id so re-posting updates it instead of stacking duplicates.
  const postWages=(month,amount)=>{
    const id=`wages-${month}`;
    const row={ id, name:"Staff wages (from 👥)", nameLao:"ຄ່າແຮງພະນັກງານ", type:"fixed", category:"salary", amount, month, deleted:false };
    const u=expenses.some(e=>e.id===id)?expenses.map(e=>e.id===id?row:e):[...expenses,row];
    setExpenses(u); stor.set("expenses",u); pushExpense(row);
    alert(`✅ ສົ່ງໄປບັນຊີແລ້ວ: ${formatKip(amount)} (${month})\nເບິ່ງໄດ້ທີ່ 📒 ບັນຊີ → ໝວດ 👥 ເງິນເດືອນ\n\nPosted to accounts — see 📒 ບັນຊີ under 👥 ເງິນເດືອນ.`);
  };
  const addSale=(o)=>{
    if(seenSaleIds.current)seenSaleIds.current.add(o.id);
    const u=[...sales,o];setSales(u);stor.set("sales",u);pushOrder(o);
    // Push to OTHER devices (even if their app is closed). Fire-and-forget.
    sendSalePush({ ...saleNotice(o), fromDeviceId:getDeviceId() });
  };
  const updateSale=(o)=>{ const u=sales.map(s=>s.id===o.id?o:s);setSales(u);stor.set("sales",u);pushOrder(o); };
  const openShift=({cash,notes})=>{ const s={id:genId(),openedAt:new Date().toISOString(),openingCash:cash,cashier:who,notes};const u=[...shifts,s];setShifts(u);stor.set("shifts",u);pushShift(s);setShiftModal(null); };
  const closeShift=({cash,notes,expected,take,targetId})=>{ const tid=targetId||currentShift.id;
    // Money taken out at closing is a till movement, never a cost.
    if(take>0){ const now=new Date().toISOString(); addExpense({ id:genId(), name:"ເອົາອອກຕອນປິດກະ", nameLao:moveInfo("drop").en, type:moveInfo("drop").type, category:"cash_drop", amount:take, month:localDay(now).slice(0,7), date:localDay(now), supplier:who, paidFrom:"till", createdAt:now, deleted:false, shiftId:tid }); }
    const u=shifts.map(s=>s.id===tid?{...s,closedAt:new Date().toISOString(),closingCash:cash,expectedCash:expected,variance:cash-expected,notes:(s.notes?s.notes+" | ":"")+(notes||"")+byWho}:s);setShifts(u);stor.set("shifts",u);pushShift(u.find(s=>s.id===tid));setShiftModal(null); };

  const resetTestData=async()=>{
    const c1=window.prompt("⚠️ ນີ້ຈະລຶບ Sales, Shifts, ແລະ Expenses ທັງໝົດ (ທັງໃນເຄື່ອງ ແລະ ໃນ Cloud).\nMenu, settings, QR ຈະຍັງຄົງຢູ່.\n\nພິມ RESET ເພື່ອຢືນຢັນ:");
    if(c1!=="RESET")return;
    // Wipe the cloud FIRST. If it fails, abort and change nothing — otherwise a
    // surviving cloud copy would just re-sync back down.
    const r=await wipeAllCloudData();
    if(!r.ok){ alert("⚠️ ລຶບ Cloud ບໍ່ສຳເລັດ: "+r.error+"\nບໍ່ໄດ້ລຶບຫຍັງ. ລອງໃໝ່ຕອນ online.\nCloud wipe failed — nothing was cleared."); return; }
    // Write a purge marker so EVERY device drops its pre-reset local rows on the
    // next sync (the merge is union-based now and never drops otherwise, so this is
    // what makes a reset actually propagate instead of getting re-uploaded).
    const purgeTs=new Date().toISOString();
    await syncSetting("dataPurgedAt", purgeTs);
    stor.set("dataPurgedAt", purgeTs);
    // Cloud is empty. Clear all local POS data + sync cursors/pending so no in-flight
    // poll or stale state re-populates. Other devices drop their copies on next sync.
    ["sales","shifts","parked","expenses","pendingSales","pendingShifts","pendingExpenses"].forEach(k=>stor.set(k,[]));
    stor.set("salesCursor","1970-01-01T00:00:00.000Z");
    stor.set("shiftsCursor","1970-01-01T00:00:00.000Z");
    stor.set("expensesCursor","1970-01-01T00:00:00.000Z");
    alert("✅ ລ້າງຂໍ້ມູນທົດສອບສຳເລັດ (local + cloud).\nອຸປະກອນອື່ນຈະລ້າງເອງພາຍໃນ ~10 ວິນາທີ.\nກຳລັງໂຫຼດໃໝ່...");
    window.location.reload();
  };

  const allowed=NAV.filter(n=>n.roles.includes(role||"cashier"));

  if(!role) return <LoginPanel info={loginInfo} refresh={refreshLogin} onLogin={loggedIn} />;
  const loginLayers=(<>
    {switching&&<LoginPanel info={loginInfo} me={session} refresh={refreshLogin} onLogin={loggedIn} onCancel={()=>setSwitching(false)} onLogout={logout} />}
    {askOwner&&<OwnerAsk owners={(loginInfo?.people||[]).filter(p=>p.role==="owner"&&p.ready)} title="ເບິ່ງຕົວເລກ" onOk={()=>{setNumLock(false);setAskOwner(false);}} onCancel={()=>setAskOwner(false)} />}
  </>);

  // Helper: mode-toggle button — defined as a plain render expression, NOT a component
  // (inner component functions cause POSView to remount on every re-render, wiping cart state)
  const modeBtn = (m, icon, label, small) => {
    const active = layoutMode === m || (layoutMode === "auto" && autoMode === m);
    const sz = small ? 26 : 30;
    return (
      <button key={m} onClick={()=>switchMode(m)} title={label} style={{
        width:sz,height:sz,minWidth:sz,borderRadius:"calc(6px * var(--r,1))",border:"none",cursor:"pointer",
        background: active ? "var(--hi,#f4d03f)" : "rgba(255,255,255,0.1)",
        color: active ? "var(--ink,#1a1a2e)" : "var(--nav,#9ca3af)",
        fontSize: small ? 11 : 13, padding:0, boxSizing:"border-box",
        display:"flex",alignItems:"center",justifyContent:"center"
      }}><Ico n={m} e={icon} s={(small?14:16)+(m==="phone"?-3:m==="tablet"?4:2)} /></button>
    );
  };

  // Shared view content — inlined JSX, not a component, so POSView's state is never lost
  const viewContent = (
    <div className={`view-content layout-${mode}`} style={{ flex:1,minWidth:0,overflowY:"auto",overflowX:"hidden" }}>
      <UpdateBanner />
      <OfflineBanner />
      {saleAlert && (
        <div onClick={()=>setSaleAlert(null)} style={{
          position:"fixed", top:16, left:"50%", transform:"translateX(-50%)", zIndex:1000,
          background:"var(--ok,#16a34a)", color:"#fff", fontFamily:"var(--font,'Noto Sans Lao',sans-serif)",
          padding:"12px 20px", borderRadius:"calc(12px * var(--r,1))", boxShadow:"0 6px 20px rgba(0,0,0,0.25)",
          fontSize:15, fontWeight:700, cursor:"pointer", maxWidth:"92%", textAlign:"center",
        }}>🔔 ຂາຍໃໝ່ / New sale &nbsp;·&nbsp; {saleAlert.text}</div>
      )}
      {view==="pos"&&<POSView onOpenShift={()=>setShiftModal("open")} menu={menu} categories={categories} addons={addons} onSale={addSale} onUpdateSale={updateSale} currentShift={currentShift} cashier={who} qrImage={qrImage} shopInfo={shopInfo} parkedOrders={parkedOrders} setParkedOrders={setParkedOrders} mode={mode} feeCfg={feeCfg} orders={{ ...orders,sales,person:session?.id?session.name:null }} />}
      {view==="shift"&&<ShiftView shifts={shifts} sales={sales} expenses={expenses} cashier={who} currentShift={currentShift} staleOpen={openShifts.slice(1)} onCloseStale={(id)=>setShiftModal({type:"close",targetId:id})} onOpen={()=>setShiftModal("open")} onClose={()=>setShiftModal("close")} onAddMove={addCashMove} onDeleteMove={deleteExpense} masked={moneyMasked} seeOpen={role==="manager"} onToggleNumbers={role==="owner"?undefined:toggleNumbers} />}
      {view==="dashboard"&&<DashboardView sales={sales} menu={menu} masked={moneyMasked} onToggleNumbers={role==="owner"?undefined:toggleNumbers} />}
      {view==="report"&&<ReportView sales={sales} masked={moneyMasked} onToggleNumbers={role==="owner"?undefined:toggleNumbers} />}
      {view==="history"&&<SalesHistoryView sales={sales} setSales={setSales} shopInfo={shopInfo} role={role} byWho={byWho} />}
      {view==="staff"&&<StaffView staff={staff} attendance={attendance} staffCfg={staffCfg} expenses={expenses} role={role} onSaveStaff={saveStaffMember} onDeleteStaff={deleteStaffMember} onSetAttendance={setAttendanceEntry} onSaveCfg={saveStaffCfg} onPostWages={postWages} />}
      {view==="production"&&<ProductionView menu={menu} categories={categories} sales={sales} production={production} onSave={saveProduction} />}
      {view==="recipe"&&<RecipeView recipes={recipes} menu={menu} costCfg={costCfg} onSaveRecipe={saveRecipe} onDeleteRecipe={deleteRecipe} onSaveCfg={saveCostCfg} />}
      {view==="accounting"&&<AccountingView phone={mode==="phone"} sales={sales} expenses={expenses} masked={moneyMasked} onToggleNumbers={role==="owner"?undefined:toggleNumbers} onAddExpense={addExpense} onEditExpense={editExpense} onDeleteExpense={deleteExpense} />}
      {view==="admin"&&<AdminView people={{ staff, info:loginInfo, refresh:refreshLogin, me:session, onOpenLogin:()=>setSwitching(true) }} menu={menu} setMenu={setMenuSync} categories={categories} setCategories={setCategoriesSync} addons={addons} setAddons={setAddonsSync} qrImage={qrImage} setQrImage={setQrImage} shopInfo={shopInfo} setShopInfo={setShopInfoSync} role={role} onResetTestData={resetTestData} onPushAll={pushAllSettings} feeCfg={feeCfg} onSaveFeeCfg={saveFeeCfg} />}
    </div>
  );

  /* ── PHONE layout: top header + content + bottom tab bar ── */
  if (mode === "phone") return (
    <div style={{ display:"flex",flexDirection:"column",width:"100%",height:"100vh",fontFamily:"var(--font,'Noto Sans Lao','Segoe UI',sans-serif)",overflow:"hidden" }}>
      <div style={{ position:"fixed",top:0,left:0,right:0,height:"calc(44px + env(safe-area-inset-top, 0px))",background:"var(--bar,#1a1a2e)",display:"flex",alignItems:"flex-end",justifyContent:"space-between",padding:"0 12px",paddingTop:"env(safe-area-inset-top, 0px)",paddingBottom:8,zIndex:200,borderBottom:"1px solid rgba(255,255,255,0.06)",flexShrink:0,boxSizing:"border-box" }}>
        <div style={{ display:"flex",alignItems:"center",gap:8 }}>
          <span className="ppb-logo" style={{ fontSize:18 }}>🥐</span>
          <button onClick={()=>setSwitching(true)} aria-label="switch person" style={{ fontSize:13,fontWeight:700,color:"var(--gold,#fde68a)",background:"rgba(255,255,255,0.1)",border:"none",borderRadius:"calc(8px * var(--r,1))",padding:"4px 10px",cursor:"pointer",fontFamily:"inherit",maxWidth:130,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}><Ico n="user" e="👤" s={14} /> {who}</button>
        </div>
        <div style={{ display:"flex",alignItems:"center",gap:5 }}>
          {modeBtn("phone","📱","Phone",true)}
          {modeBtn("tablet","📲","Tablet",true)}
          {modeBtn("desktop","💻","Desktop",true)}
        </div>
      </div>
      <div className={`view-content layout-${mode}`} style={{ flex:1,minWidth:0,overflowY:"auto",overflowX:"hidden",paddingTop:"calc(44px + env(safe-area-inset-top, 0px))",paddingBottom:"calc(64px + env(safe-area-inset-bottom, 0px))" }}>
        <UpdateBanner />
        <OfflineBanner />
        {view==="pos"&&<POSView onOpenShift={()=>setShiftModal("open")} menu={menu} categories={categories} addons={addons} onSale={addSale} onUpdateSale={updateSale} currentShift={currentShift} cashier={who} qrImage={qrImage} shopInfo={shopInfo} parkedOrders={parkedOrders} setParkedOrders={setParkedOrders} mode={mode} feeCfg={feeCfg} orders={{ ...orders,sales,person:session?.id?session.name:null }} />}
        {view==="shift"&&<ShiftView shifts={shifts} sales={sales} expenses={expenses} cashier={who} currentShift={currentShift} staleOpen={openShifts.slice(1)} onCloseStale={(id)=>setShiftModal({type:"close",targetId:id})} onOpen={()=>setShiftModal("open")} onClose={()=>setShiftModal("close")} onAddMove={addCashMove} onDeleteMove={deleteExpense} masked={moneyMasked} seeOpen={role==="manager"} onToggleNumbers={role==="owner"?undefined:toggleNumbers} />}
        {view==="dashboard"&&<DashboardView sales={sales} menu={menu} masked={moneyMasked} onToggleNumbers={role==="owner"?undefined:toggleNumbers} />}
      {view==="report"&&<ReportView sales={sales} masked={moneyMasked} onToggleNumbers={role==="owner"?undefined:toggleNumbers} />}
        {view==="history"&&<SalesHistoryView sales={sales} setSales={setSales} shopInfo={shopInfo} role={role} byWho={byWho} />}
        {view==="staff"&&<StaffView staff={staff} attendance={attendance} staffCfg={staffCfg} expenses={expenses} role={role} onSaveStaff={saveStaffMember} onDeleteStaff={deleteStaffMember} onSetAttendance={setAttendanceEntry} onSaveCfg={saveStaffCfg} onPostWages={postWages} />}
      {view==="production"&&<ProductionView menu={menu} categories={categories} sales={sales} production={production} onSave={saveProduction} />}
      {view==="recipe"&&<RecipeView recipes={recipes} menu={menu} costCfg={costCfg} onSaveRecipe={saveRecipe} onDeleteRecipe={deleteRecipe} onSaveCfg={saveCostCfg} />}
      {view==="accounting"&&<AccountingView phone={mode==="phone"} sales={sales} expenses={expenses} masked={moneyMasked} onToggleNumbers={role==="owner"?undefined:toggleNumbers} onAddExpense={addExpense} onEditExpense={editExpense} onDeleteExpense={deleteExpense} />}
        {view==="admin"&&<AdminView people={{ staff, info:loginInfo, refresh:refreshLogin, me:session, onOpenLogin:()=>setSwitching(true) }} menu={menu} setMenu={setMenuSync} categories={categories} setCategories={setCategoriesSync} addons={addons} setAddons={setAddonsSync} qrImage={qrImage} setQrImage={setQrImage} shopInfo={shopInfo} setShopInfo={setShopInfoSync} role={role} onResetTestData={resetTestData} onPushAll={pushAllSettings} feeCfg={feeCfg} onSaveFeeCfg={saveFeeCfg} />}
      </div>
      <div style={{ position:"fixed",bottom:0,left:0,right:0,height:"calc(64px + env(safe-area-inset-bottom, 0px))",background:"var(--bar,#1a1a2e)",display:"flex",alignItems:"flex-start",paddingBottom:"env(safe-area-inset-bottom, 0px)",zIndex:200,borderTop:"1px solid rgba(255,255,255,0.08)",boxSizing:"border-box" }}>
        {allowed.map(n=>(
          <button key={n.id} onClick={()=>setView(n.id)} style={{
            flex:1,height:64,border:"none",cursor:"pointer",
            background:view===n.id?"var(--hi-soft,rgba(244,208,63,0.15))":"transparent",
            color:view===n.id?"var(--gold,#f4d03f)":"var(--nav,#6b7280)",
            display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
            gap:2,position:"relative",padding:0,boxSizing:"border-box",
            borderTop:view===n.id?"2px solid var(--hi,#f4d03f)":"2px solid transparent"
          }}>
            <span style={{ fontSize:22,lineHeight:1 }}><Ico n={n.id==="pos"?"store":n.id} e={n.icon} s={22} /></span>
            <span style={{ fontSize:9,fontWeight:600,lineHeight:1 }}>{n.label}</span>
            {n.id==="shift"&&currentShift&&<span style={{ position:"absolute",top:6,right:"calc(50% - 14px)",width:7,height:7,borderRadius:"50%",background:"var(--ok,#16a34a)" }} />}
            {n.id==="pos"&&parkedOrders.length>0&&<span style={{ position:"absolute",top:6,right:"calc(50% - 18px)",minWidth:16,height:16,borderRadius:"calc(8px * var(--r,1))",background:"var(--warn,#ea580c)",color:"#fff",fontSize:9,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",padding:"0 3px" }}>{parkedOrders.length}</span>}
          </button>
        ))}
      </div>
      {loginLayers}
      {shiftModal&&<ShiftModal lastClosed={lastClosed} type={typeof shiftModal==="string"?shiftModal:shiftModal.type} currentShift={typeof shiftModal==="object"&&shiftModal.targetId?shifts.find(x=>x.id===shiftModal.targetId):currentShift} sales={sales} expenses={expenses} onSubmit={shiftModal==="open"?openShift:(d)=>closeShift({...d,targetId:typeof shiftModal==="object"?shiftModal.targetId:undefined})} onCancel={()=>setShiftModal(null)} />}
    </div>
  );

  /* ── TABLET / DESKTOP layout: left sidebar ── */
  return (
    <div style={{ display:"flex",width:"100%",height:"100vh",fontFamily:"var(--font,'Noto Sans Lao','Segoe UI',sans-serif)",overflow:"hidden" }}>
      <div style={{ width:70,minWidth:70,maxWidth:70,background:"var(--bar,#1a1a2e)",display:"flex",flexDirection:"column",alignItems:"center",padding:"14px 0",gap:3,flexShrink:0,overflow:"hidden" }}>
        <div className="ppb-logo" style={{ fontSize:26,marginBottom:14,lineHeight:1 }}>🥐</div>
        <div className="ppb-side" style={{ flex:"1 1 0",minHeight:0,overflowY:"auto",display:"flex",flexDirection:"column",alignItems:"center",gap:3,width:"100%",scrollbarWidth:"none" }}>
        {allowed.map(n=>(
          <button key={n.id} onClick={()=>setView(n.id)} style={{
            width:54,height:54,minWidth:54,maxWidth:54,
            borderRadius:"calc(13px * var(--r,1))",border:"none",cursor:"pointer",
            background:view===n.id?"var(--hi,#f4d03f)":"transparent",
            color:view===n.id?"var(--ink,#1a1a2e)":"var(--nav,#6b7280)",
            display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
            gap:2,position:"relative",padding:0,boxSizing:"border-box",flexShrink:0,overflow:"hidden"
          }}>
            <span style={{ fontSize:20,lineHeight:1 }}><Ico n={n.id==="pos"?"store":n.id} e={n.icon} s={22} /></span>
            <span style={{ fontSize:9,fontWeight:600,lineHeight:1 }}>{n.label}</span>
            {n.id==="shift"&&currentShift&&<span style={{ position:"absolute",top:4,right:6,width:7,height:7,borderRadius:"50%",background:"var(--ok,#16a34a)" }} />}
            {n.id==="pos"&&parkedOrders.length>0&&<span style={{ position:"absolute",top:4,right:6,minWidth:16,height:16,borderRadius:"calc(8px * var(--r,1))",background:"var(--warn,#ea580c)",color:"#fff",fontSize:9,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",padding:"0 3px" }}>{parkedOrders.length}</span>}
          </button>
        ))}
        </div>
        <div style={{ display:"flex",flexDirection:"column",gap:4,margin:"6px 0 8px",flexShrink:0 }}>
          {modeBtn("phone","📱","Phone",false)}
          {modeBtn("tablet","📲","Tablet",false)}
          {modeBtn("desktop","💻","Desktop",false)}
        </div>
        <div style={{ textAlign:"center",marginBottom:6 }}>
          <button onClick={()=>setSwitching(true)} aria-label="switch person" title="ປ່ຽນຄົນ" style={{ width:58,minHeight:52,borderRadius:"calc(10px * var(--r,1))",border:"none",background:"rgba(255,255,255,0.1)",color:"var(--gold,#fde68a)",cursor:"pointer",padding:"5px 2px",fontFamily:"inherit",overflow:"hidden" }}><div style={{ fontSize:17 }}><Ico n="user" e="👤" /></div><div style={{ fontSize:11,fontWeight:700,lineHeight:1.25,overflowWrap:"anywhere" }}>{who}</div></button>
        </div>
      </div>
      {viewContent}
      {loginLayers}
      {shiftModal&&<ShiftModal lastClosed={lastClosed} type={typeof shiftModal==="string"?shiftModal:shiftModal.type} currentShift={typeof shiftModal==="object"&&shiftModal.targetId?shifts.find(x=>x.id===shiftModal.targetId):currentShift} sales={sales} expenses={expenses} onSubmit={shiftModal==="open"?openShift:(d)=>closeShift({...d,targetId:typeof shiftModal==="object"?shiftModal.targetId:undefined})} onCancel={()=>setShiftModal(null)} />}
    </div>
  );
}
