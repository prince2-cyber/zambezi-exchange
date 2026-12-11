// Zambezi Exchange — design system and MVP screens.
// Run this plugin once in the blank Figma file. It creates:
//   Cover · Foundations · Screens · Components
// Everything is made of auto-layout frames, text styles and paint styles,
// so it stays editable.

const HEX = {
  navy950: '#061220',
  navy900: '#0a1b2d',
  navy800: '#10263c',
  navy700: '#17334d',
  navy600: '#24455f',
  emerald800: '#05603f',
  emerald700: '#07714e',
  emerald600: '#0b8f63',
  emerald500: '#10a877',
  emerald400: '#34c79a',
  emerald100: '#d6f5e7',
  emerald50: '#ecfdf5',
  silver400: '#a9b8c6',
  silver300: '#c7d2dd',
  silver200: '#dde5ec',
  silver100: '#eef2f6',
  silver50: '#f7fafc',
  white: '#ffffff',
  amber50: '#fffbeb',
  amber200: '#fde68a',
  amber900: '#78350f',
  red50: '#fef2f2',
  red700: '#b91c1c',
};

const FONT = {
  regular: { family: 'Inter', style: 'Regular' },
  medium: { family: 'Inter', style: 'Medium' },
  semibold: { family: 'Inter', style: 'Semi Bold' },
  bold: { family: 'Inter', style: 'Bold' },
};

function rgb(hex) {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
  };
}

function solid(hex, opacity) {
  const paint = { type: 'SOLID', color: rgb(hex) };
  if (opacity !== undefined) paint.opacity = opacity;
  return paint;
}

const PAINT = {};
const TEXT = {};

function paintStyle(name, hex) {
  const s = figma.createPaintStyle();
  s.name = 'Zambezi/' + name;
  s.paints = [solid(hex)];
  PAINT[name] = s;
  return s;
}

function textStyle(name, font, size, lineHeight, hex, letterSpacing) {
  const s = figma.createTextStyle();
  s.name = 'Zambezi/' + name;
  s.fontName = font;
  s.fontSize = size;
  s.lineHeight = { unit: 'PIXELS', value: lineHeight };
  s.fills = [solid(hex)];
  if (letterSpacing) s.letterSpacing = { unit: 'PERCENT', value: letterSpacing };
  TEXT[name] = s;
  return s;
}

function buildStyles() {
  paintStyle('Navy 950', HEX.navy950);
  paintStyle('Navy 900', HEX.navy900);
  paintStyle('Navy 800', HEX.navy800);
  paintStyle('Navy 700', HEX.navy700);
  paintStyle('Navy 600', HEX.navy600);
  paintStyle('Emerald 700', HEX.emerald700);
  paintStyle('Emerald 600', HEX.emerald600);
  paintStyle('Emerald 500', HEX.emerald500);
  paintStyle('Emerald 400', HEX.emerald400);
  paintStyle('Silver 400', HEX.silver400);
  paintStyle('Silver 300', HEX.silver300);
  paintStyle('Silver 200', HEX.silver200);
  paintStyle('Silver 100', HEX.silver100);
  paintStyle('Silver 50', HEX.silver50);
  paintStyle('White', HEX.white);

  textStyle('Display', FONT.semibold, 32, 40, HEX.navy950);
  textStyle('H1', FONT.semibold, 24, 32, HEX.navy950);
  textStyle('H2', FONT.semibold, 18, 26, HEX.navy950);
  textStyle('H3', FONT.semibold, 16, 24, HEX.navy950);
  textStyle('Body', FONT.regular, 15, 23, HEX.navy600);
  textStyle('Body Dark', FONT.regular, 15, 23, HEX.navy900);
  textStyle('Strong', FONT.semibold, 15, 22, HEX.navy950);
  textStyle('Medium', FONT.medium, 15, 22, HEX.navy950);
  textStyle('Small', FONT.regular, 13, 19, HEX.navy600);
  textStyle('Micro', FONT.medium, 11, 16, HEX.navy600);
  textStyle('Caps', FONT.semibold, 11, 16, HEX.navy600, 8);
  textStyle('Button', FONT.semibold, 16, 20, HEX.white);
  textStyle('Button Small', FONT.medium, 14, 18, HEX.navy800);
  textStyle('Brand', FONT.semibold, 14, 20, HEX.navy950);
  textStyle('Chip', FONT.semibold, 11, 14, HEX.navy700, 4);
}

function makeFrame(name, width, opts) {
  const o = opts || {};
  const f = figma.createFrame();
  f.name = name;
  f.resize(width, o.height || 10);
  f.layoutMode = o.dir || 'VERTICAL';
  f.primaryAxisSizingMode = o.height ? 'FIXED' : 'AUTO';
  f.counterAxisSizingMode = 'FIXED';
  if (o.height) f.resize(width, o.height);
  f.fills = o.bg ? [solid(o.bg)] : [];
  f.itemSpacing = o.gap || 0;
  f.paddingTop = o.pt || 0;
  f.paddingBottom = o.pb || 0;
  f.paddingLeft = o.pl || 0;
  f.paddingRight = o.pr || 0;
  if (o.pad !== undefined) {
    f.paddingTop = o.pad;
    f.paddingBottom = o.pad;
    f.paddingLeft = o.pad;
    f.paddingRight = o.pad;
  }
  if (o.radius) f.cornerRadius = o.radius;
  if (o.stroke) {
    f.strokes = [solid(o.stroke)];
    f.strokeWeight = o.strokeWeight || 1;
    f.strokeAlign = 'INSIDE';
  }
  if (o.center) {
    f.primaryAxisAlignItems = 'CENTER';
    f.counterAxisAlignItems = 'CENTER';
  } else if (o.counterAlign) {
    f.counterAxisAlignItems = o.counterAlign;
  }
  if (o.mainAlign) f.primaryAxisAlignItems = o.mainAlign;
  if (o.wrap) {
    f.layoutWrap = 'WRAP';
    f.counterAxisSpacing = o.gap || 0;
  }
  if (o.clip) f.clipsContent = true;
  if (o.shadow) {
    f.effects = [
      {
        type: 'DROP_SHADOW',
        color: { r: 0.024, g: 0.071, b: 0.125, a: 0.06 },
        offset: { x: 0, y: 1 },
        radius: 2,
        spread: 0,
        visible: true,
        blendMode: 'NORMAL',
      },
    ];
  }
  return f;
}

function text(chars, style, opts) {
  const o = opts || {};
  const t = figma.createText();
  t.name = o.name || chars.slice(0, 40);
  t.textStyleId = TEXT[style].id;
  t.characters = chars;
  if (o.color) t.fills = [solid(o.color)];
  t.textAutoResize = 'HEIGHT';
  if (o.width) t.resize(o.width, 10);
  if (o.align) t.textAlignHorizontal = o.align;
  return t;
}

function card(name, width, opts) {
  const o = opts || {};
  return makeFrame(name, width, {
    bg: 'white',
    radius: 12,
    pad: o.pad === undefined ? 20 : o.pad,
    gap: o.gap === undefined ? 12 : o.gap,
    stroke: HEX.silver200,
    shadow: true,
  });
}

function button(label, kind, width) {
  const primary = kind === 'primary';
  const disabled = kind === 'disabled';
  const bg = primary ? HEX.emerald600 : HEX.white;
  const f = makeFrame(label + ' button', width, {
    dir: 'HORIZONTAL',
    height: primary ? 44 : 38,
    gap: 8,
    radius: 8,
    bg: bg,
    stroke: primary || ghost ? undefined : HEX.silver300,
    center: true,
  });
  const t = text(label, primary ? 'Button' : 'Button Small', {
    color: primary ? HEX.white : HEX.navy800,
    name: label,
  });
  f.appendChild(t);
  if (disabled) f.opacity = 0.55;
  return f;
}

function chip(label, tone) {
  const tones = {
    verified: [HEX.emerald50, HEX.emerald700, HEX.emerald100],
    pending: [HEX.amber50, HEX.amber900, HEX.amber200],
    accepted: [HEX.emerald50, HEX.emerald700, HEX.emerald100],
    paid: [HEX.emerald50, HEX.emerald700, HEX.emerald100],
    owed: [HEX.amber50, HEX.amber900, HEX.amber200],
    new: [HEX.emerald100, HEX.emerald800, HEX.emerald400],
    neutral: [HEX.silver100, HEX.navy700, HEX.silver200],
    decline: [HEX.red50, HEX.red700, HEX.red50],
  };
  const t = tones[tone] || tones.neutral;
  const f = makeFrame(label + ' chip', 10, {
    dir: 'HORIZONTAL',
    gap: 6,
    bg: t[0],
    radius: 999,
    pt: 4,
    pb: 4,
    pl: 10,
    pr: 10,
    stroke: t[2],
  });
  f.appendChild(text(label.toUpperCase(), 'Chip', { color: t[1], name: label }));
  return f;
}

function field(label, value, width, hint) {
  const wrap = makeFrame(label + ' field', width, { gap: 6 });
  wrap.appendChild(text(label, 'Medium', { color: HEX.navy800, name: label + ' label' }));
  const box = makeFrame(label + ' input', width, {
    height: 44,
    pad: 12,
    bg: HEX.white,
    radius: 8,
    stroke: HEX.silver300,
    mainAlign: 'CENTER',
  });
  box.appendChild(
    text(value, 'Body', { color: HEX.navy900, width: width - 26, name: label + ' value' }),
  );
  wrap.appendChild(box);
  if (hint) wrap.appendChild(text(hint, 'Small', { width: width }));
  return wrap;
}

function divider(width) {
  const f = makeFrame('Divider', width, { height: 1, bg: HEX.silver200 });
  return f;
}

function backLink(label) {
  return text('← ' + label, 'Small', { color: HEX.emerald700, name: 'Back link' });
}

function screen(name) {
  // Height follows the content, so no screen is clipped. Width stays at 390 px.
  return makeFrame(name, 390, { gap: 0, bg: HEX.silver100 });
}

function appHeader(unread) {
  const wrap = makeFrame('App header', 390, { gap: 0 });

  const banner = makeFrame('Demo banner', 390, {
    height: 30,
    bg: HEX.navy950,
    pt: 7,
    pb: 7,
    pl: 16,
    pr: 16,
    mainAlign: 'CENTER',
    dir: 'HORIZONTAL',
  });
  banner.appendChild(
    text('DEMO DATA · Names, prices and commissions are fake', 'Micro', {
      color: HEX.silver300,
      name: 'Demo banner text',
      width: 340,
    }),
  );

  const bar = makeFrame('Bar', 390, {
    height: 62,
    bg: HEX.white,
    stroke: HEX.silver200,
    dir: 'HORIZONTAL',
    pl: 16,
    pr: 16,
    gap: 12,
    counterAlign: 'CENTER',
  });

  const brand = makeFrame('Brand', 154, { dir: 'HORIZONTAL', gap: 8, counterAlign: 'CENTER' });
  const logo = makeFrame('Logo', 32, {
    height: 32,
    bg: HEX.navy950,
    radius: 8,
    center: true,
  });
  logo.appendChild(text('ZE', 'Micro', { color: HEX.emerald400, name: 'ZE' }));
  brand.appendChild(logo);
  brand.appendChild(text('Zambezi Exchange', 'Brand', { name: 'Brand name', width: 114 }));

  const right = makeFrame('Header actions', 178, {
    dir: 'HORIZONTAL',
    gap: 12,
    counterAlign: 'CENTER',
  });
  const updates = makeFrame('Updates link', 89, {
    dir: 'HORIZONTAL',
    gap: 6,
    pt: 5,
    pb: 5,
    pl: 8,
    pr: 8,
    counterAlign: 'CENTER',
    radius: 6,
  });
  updates.appendChild(text('Updates', 'Body Dark', { color: HEX.navy700, name: 'Updates' }));
  const badge = makeFrame('Unread badge', 20, {
    height: 20,
    bg: HEX.emerald600,
    radius: 999,
    center: true,
  });
  badge.appendChild(text('1', 'Micro', { color: HEX.white, name: 'Unread count' }));
  updates.appendChild(badge);
  right.appendChild(updates);
  right.appendChild(button('Sign out', 'secondary', 77));

  bar.appendChild(brand);
  bar.appendChild(right);

  wrap.appendChild(banner);
  wrap.appendChild(bar);
  return wrap;
}

function contentArea() {
  return makeFrame('Content', 390, {
    gap: 16,
    pt: 24,
    pb: 32,
    pl: 16,
    pr: 16,
    mainAlign: 'MIN',
  });
}

function pageTitle(eyebrow, title, body) {
  const wrap = makeFrame(title + ' heading', 358, { gap: 4 });
  if (eyebrow) wrap.appendChild(text(eyebrow.toUpperCase(), 'Caps', { name: 'Eyebrow' }));
  wrap.appendChild(text(title, 'H1', { name: 'Page title' }));
  if (body) wrap.appendChild(text(body, 'Body', { width: 358, name: 'Page intro' }));
  return wrap;
}

function rowOfStats(items, width) {
  const row = makeFrame('Figures', width, { dir: 'HORIZONTAL', gap: 8 });
  const cell = Math.floor((width - 16) / items.length);
  items.forEach(function (it) {
    const c = makeFrame(it[0], cell, { gap: 2 });
    c.appendChild(text(it[0], 'Small', { width: cell, name: it[0] + ' label' }));
    c.appendChild(text(it[1], 'Strong', { width: cell, name: it[0] + ' value' }));
    row.appendChild(c);
  });
  return row;
}

// ---------------------------------------------------------------- screens

function login() {
  const s = screen('01 · Sign in');
  const page = makeFrame('Page', 390, {
    bg: HEX.silver100,
    gap: 20,
    pt: 64,
    pb: 32,
    pl: 16,
    pr: 16,
  });
  page.appendChild(text('ZAMBEZI EXCHANGE', 'Caps', { color: HEX.navy600, name: 'Wordmark' }));
  page.appendChild(text('Victoria Falls tourism network', 'Small', { name: 'Strapline' }));

  const c = card('Sign in card', 358, { gap: 14, pad: 24 });
  c.appendChild(text('Sign in', 'H1', { name: 'Title' }));
  c.appendChild(text('For verified supplier, hotel and agent accounts.', 'Body', { width: 310 }));
  c.appendChild(field('Email', 'seller.ilala@demo.example.invalid', 310));
  c.appendChild(field('Password', '••••••••••••', 310));
  c.appendChild(button('Sign in', 'primary', 310));
  c.appendChild(text('No account yet? Create an organisation account', 'Small', {
    color: HEX.emerald700,
    width: 310,
    name: 'Sign up link',
  }));
  page.appendChild(c);
  s.appendChild(page);
  return s;
}

function dashboard() {
  const s = screen('02 · Dashboard (seller)');
  s.appendChild(appHeader(1));
  const c = contentArea();
  c.appendChild(text('FAKE', 'H1', { name: 'Org name' }));
  c.appendChild(
    text('Signed in as seller.ilala@demo.example.invalid', 'Small', { name: 'Signed in as' }),
  );

  const org = card('Organisation card', 358, { gap: 8 });
  org.appendChild(text('YOUR ORGANISATION', 'Caps', { name: 'Section label' }));
  const orgRow = makeFrame('Org row', 318, {
    dir: 'HORIZONTAL',
    gap: 12,
    counterAlign: 'CENTER',
  });
  const orgText = makeFrame('Org text', 260, { gap: 2 });
  orgText.appendChild(
    text('FAKE — Ilala Front Desk (DEMO)', 'H3', { width: 260, name: 'Org full name' }),
  );
  orgText.appendChild(text('Hotel / agent', 'Body', { name: 'Org role' }));
  orgRow.appendChild(orgText);
  orgRow.appendChild(chip('Verified', 'verified'));
  org.appendChild(orgRow);
  c.appendChild(org);

  const tools = card('Seller tools card', 358, { gap: 10 });
  tools.appendChild(text('Seller tools', 'H3', { name: 'Tools title' }));
  tools.appendChild(
    text('Browse unsold seats from verified suppliers and request them for a named guest.', 'Body', {
      width: 318,
    }),
  );
  const grid = makeFrame('Tool buttons', 318, { dir: 'HORIZONTAL', gap: 8, wrap: true });
  grid.appendChild(button('Live drops', 'secondary', 104));
  grid.appendChild(button('My requests', 'secondary', 110));
  grid.appendChild(button('Bookings', 'secondary', 92));
  grid.appendChild(button('Statement', 'secondary', 95));
  tools.appendChild(grid);
  c.appendChild(tools);

  s.appendChild(c);
  return s;
}

function market() {
  const s = screen('03 · Live drops');
  s.appendChild(appHeader(1));
  const c = contentArea();

  const head = makeFrame('Heading row', 358, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const headText = makeFrame('Heading text', 250, { gap: 4 });
  headText.appendChild(text('HOTEL / AGENT', 'Caps', { name: 'Eyebrow' }));
  headText.appendChild(text('Live drops', 'H1', { name: 'Page title' }));
  headText.appendChild(
    text('Unsold seats released by verified suppliers. Request seats for a named guest.', 'Body', {
      width: 250,
    }),
  );
  head.appendChild(headText);
  head.appendChild(button('My requests', 'secondary', 106));
  c.appendChild(head);

  const drop = card('Drop card', 358, { gap: 12 });
  const top = makeFrame('Drop top', 318, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const dropText = makeFrame('Drop text', 220, { gap: 2 });
  dropText.appendChild(text('FAKE — Sunset Cruise (DEMO)', 'H3', { width: 220, name: 'Product' }));
  dropText.appendChild(
    text('FAKE — Zambezi Sunset Cruises (DEMO) · 12 Dec 2026 at 16:30', 'Small', { width: 220 }),
  );
  top.appendChild(dropText);
  top.appendChild(chip('12 seats', 'verified'));
  drop.appendChild(top);
  drop.appendChild(rowOfStats([['Guest price', '$90.00'], ['Your commission', '$10.80/seat'], ['Requests close', '12 Dec, 18:00']], 318));
  drop.appendChild(text('Pickup at Ilala Lodge at 15:45.', 'Small', { width: 318 }));
  drop.appendChild(button('Request seats', 'primary', 318));
  c.appendChild(drop);

  const drop2 = card('Drop card 2', 358, { gap: 10 });
  const top2 = makeFrame('Drop top 2', 318, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const drop2Text = makeFrame('Drop text 2', 220, { gap: 2 });
  drop2Text.appendChild(text('FAKE — Half-Day Rafting (DEMO)', 'H3', { width: 220, name: 'Product 2' }));
  drop2Text.appendChild(
    text('FAKE — Falls Adventure Rafting (DEMO) · 12 Dec 2026 at 08:00', 'Small', { width: 220 }),
  );
  top2.appendChild(drop2Text);
  top2.appendChild(chip('4 seats', 'verified'));
  drop2.appendChild(top2);
  drop2.appendChild(rowOfStats([['Guest price', '$120.00'], ['Your commission', '$14.40/seat'], ['Requests close', '12 Dec, 06:30']], 318));
  drop2.appendChild(button('Request seats', 'primary', 318));
  c.appendChild(drop2);

  s.appendChild(c);
  return s;
}

function requestForm() {
  const s = screen('04 · Request seats');
  s.appendChild(appHeader(1));
  const c = contentArea();
  c.appendChild(backLink('Live drops'));
  c.appendChild(text('FAKE — Sunset Cruise (DEMO)', 'H1', { width: 358, name: 'Product' }));
  c.appendChild(
    text('FAKE — Zambezi Sunset Cruises (DEMO) · 12 Dec 2026 at 16:30', 'Body', { width: 358 }),
  );

  const info = card('Drop summary', 358, { gap: 12 });
  info.appendChild(rowOfStats([['Guest price', '$90.00'], ['Your commission', '$10.80/seat'], ['Seats left', '12']], 318));
  c.appendChild(info);

  const form = card('Request form', 358, { gap: 14 });
  form.appendChild(text('Request seats', 'H2', { name: 'Form title' }));
  form.appendChild(field('Guest name', 'DEMO Guest — Grace Ncube', 318));
  form.appendChild(field('Guest contact', '+263 71 222 3333', 318, 'The supplier uses this only for this booking.'));
  form.appendChild(field('Seats', '2', 318, '2 seats left on this drop.'));
  form.appendChild(field('Note to supplier (optional)', 'Pickup at Ilala Lodge, 15:45', 318));
  form.appendChild(button('Send request', 'primary', 318));
  form.appendChild(
    text('Seats are not held. The supplier confirms first.', 'Small', { width: 318 }),
  );
  c.appendChild(form);

  s.appendChild(c);
  return s;
}

function requests() {
  const s = screen('05 · My requests');
  s.appendChild(appHeader(1));
  const c = contentArea();

  const head = makeFrame('Heading row', 358, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const headText = makeFrame('Heading text', 230, { gap: 4 });
  headText.appendChild(text('HOTEL / AGENT', 'Caps', { name: 'Eyebrow' }));
  headText.appendChild(text('My requests', 'H1', { name: 'Page title' }));
  headText.appendChild(
    text('A request becomes a booking only when the supplier confirms it.', 'Body', { width: 230 }),
  );
  head.appendChild(headText);
  head.appendChild(button('Browse drops', 'primary', 126));
  c.appendChild(head);

  const pending = card('Request card — pending', 358, { gap: 12 });
  const pTop = makeFrame('Request top', 318, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const pText = makeFrame('Request text', 220, { gap: 2 });
  pText.appendChild(text('FAKE — Falls Adventure Rafting (DEMO)', 'H3', { width: 220, name: 'Product' }));
  pText.appendChild(text('11 Dec 2026 at 08:00', 'Small', { name: 'When' }));
  pTop.appendChild(pText);
  pTop.appendChild(chip('Pending', 'pending'));
  pending.appendChild(pTop);
  pending.appendChild(
    rowOfStats([['Guest', 'DEMO Guest — Grace Ncube · 2 seats'], ['Contact', '+263 71 222 3333']], 318),
  );
  pending.appendChild(text('Pickup at Ilala Lodge 07:30', 'Small', { width: 318 }));
  pending.appendChild(button('Withdraw request', 'secondary', 160));
  c.appendChild(pending);

  const accepted = card('Request card — accepted', 358, { gap: 12 });
  const aTop = makeFrame('Request top', 318, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const aText = makeFrame('Request text', 220, { gap: 2 });
  aText.appendChild(text('FAKE — Sunset Cruise (DEMO)', 'H3', { width: 220, name: 'Product' }));
  aText.appendChild(
    text('FAKE — Zambezi Sunset Cruises (DEMO) · 10 Dec 2026 at 16:30', 'Small', { width: 220 }),
  );
  aTop.appendChild(aText);
  aTop.appendChild(chip('Accepted', 'accepted'));
  accepted.appendChild(aTop);
  accepted.appendChild(
    rowOfStats([['Guest', 'DEMO Guest — John Moyo · 2 seats'], ['Contact', '+263 77 000 0000']], 318),
  );
  c.appendChild(accepted);

  s.appendChild(c);
  return s;
}

function statement() {
  const s = screen('06 · Commission statement');
  s.appendChild(appHeader(1));
  const c = contentArea();

  const head = makeFrame('Heading row', 358, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const headText = makeFrame('Heading text', 230, { gap: 4 });
  headText.appendChild(text('HOTEL / AGENT', 'Caps', { name: 'Eyebrow' }));
  headText.appendChild(text('Commission statement', 'H1', { name: 'Page title' }));
  headText.appendChild(
    text('Commission owed to you by suppliers on confirmed bookings.', 'Body', { width: 230 }),
  );
  head.appendChild(headText);
  head.appendChild(button('Bookings', 'secondary', 96));
  c.appendChild(head);

  c.appendChild(
    text(
      'This statement records commissions. It does not move money. Settlement happens between the two businesses, outside this app.',
      'Small',
      { width: 358 },
    ),
  );

  const totals = makeFrame('Month summary', 358, { gap: 6 });
  totals.appendChild(text('December 2026', 'H2', { name: 'Month' }));
  totals.appendChild(
    text('2 bookings · gross $180.00 · commission $21.60 · unpaid $10.80', 'Body', { width: 358 }),
  );
  totals.appendChild(button('Download CSV', 'secondary', 140));
  c.appendChild(totals);

  const entry = card('Commission entry — paid', 358, { gap: 12 });
  const eTop = makeFrame('Entry top', 318, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const eText = makeFrame('Entry text', 210, { gap: 2 });
  eText.appendChild(text('FAKE — Sunset Cruise (DEMO)', 'H3', { width: 210, name: 'Product' }));
  eText.appendChild(
    text('DEMO Guest — John Moyo · 2 pax · supplier FAKE — Zambezi Sunset Cruises (DEMO)', 'Small', {
      width: 210,
    }),
  );
  eTop.appendChild(eText);
  eTop.appendChild(chip('Paid', 'paid'));
  entry.appendChild(eTop);
  entry.appendChild(divider(318));
  entry.appendChild(
    rowOfStats([['Gross', '$90.00'], ['Commission', '$10.80 (12%)'], ['To supplier', '$79.20']], 318),
  );
  entry.appendChild(text('Marked paid on 10 Dec 2026.', 'Small', { name: 'Paid on' }));
  entry.appendChild(button('Dispute', 'secondary', 92));
  c.appendChild(entry);

  const entry2 = card('Commission entry — owed', 358, { gap: 12 });
  const e2Top = makeFrame('Entry top 2', 318, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const e2Text = makeFrame('Entry text 2', 210, { gap: 2 });
  e2Text.appendChild(text('FAKE — Sunset Cruise (DEMO)', 'H3', { width: 210, name: 'Product' }));
  e2Text.appendChild(text('FAKE Guest A (DEMO) · 2 pax', 'Small', { width: 210 }));
  e2Top.appendChild(e2Text);
  e2Top.appendChild(chip('Owed', 'owed'));
  entry2.appendChild(e2Top);
  entry2.appendChild(divider(318));
  entry2.appendChild(
    rowOfStats([['Gross', '$90.00'], ['Commission', '$10.80 (12%)'], ['To supplier', '$79.20']], 318),
  );
  const actions = makeFrame('Entry actions', 318, { dir: 'HORIZONTAL', gap: 8 });
  actions.appendChild(button('Mark paid', 'secondary', 104));
  actions.appendChild(button('Dispute', 'secondary', 92));
  entry2.appendChild(actions);
  c.appendChild(entry2);

  s.appendChild(c);
  return s;
}

function updates() {
  const s = screen('07 · Updates');
  s.appendChild(appHeader(1));
  const c = contentArea();

  const head = makeFrame('Heading row', 358, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const headText = makeFrame('Heading text', 230, { gap: 4 });
  headText.appendChild(text('Updates', 'H1', { name: 'Page title' }));
  headText.appendChild(
    text('New requests and their outcomes. 1 unread.', 'Body', { width: 230 }),
  );
  head.appendChild(headText);
  head.appendChild(button('Mark all read', 'secondary', 118));
  c.appendChild(head);

  const note = makeFrame('Notification — unread', 358, {
    bg: HEX.emerald50,
    radius: 12,
    pad: 16,
    gap: 4,
    stroke: HEX.emerald100,
  });
  const nTop = makeFrame('Notification top', 326, {
    dir: 'HORIZONTAL',
    gap: 12,
    mainAlign: 'SPACE_BETWEEN',
  });
  const nText = makeFrame('Notification text', 250, { gap: 2 });
  nText.appendChild(text('Booking confirmed', 'Strong', { name: 'Notification title' }));
  nText.appendChild(
    text('FAKE — Sunset Cruise (DEMO) · DEMO Guest — John Moyo · 2 seats', 'Body', {
      width: 250,
    }),
  );
  nText.appendChild(text('10 Dec, 13:05', 'Small', { name: 'Notification time' }));
  nTop.appendChild(nText);
  nTop.appendChild(chip('New', 'new'));
  note.appendChild(nTop);
  note.appendChild(
    text('See my requests', 'Small', { color: HEX.emerald700, name: 'Notification link' }),
  );
  c.appendChild(note);

  const read = makeFrame('Notification — read', 358, {
    bg: HEX.white,
    radius: 12,
    pad: 16,
    gap: 4,
    stroke: HEX.silver200,
  });
  read.appendChild(text('Request declined', 'Strong', { name: 'Notification title' }));
  read.appendChild(
    text('FAKE — Half-Day Rafting (DEMO) · No seats left at the launch point', 'Body', { width: 326 }),
  );
  read.appendChild(text('9 Dec, 17:20', 'Small', { name: 'Notification time' }));
  c.appendChild(read);

  s.appendChild(c);
  return s;
}

// ---------------------------------------------------------------- style pages

function cover() {
  const page = makeFrame('Cover', 900, {
    height: 620,
    bg: HEX.navy950,
    pad: 64,
    gap: 24,
  });
  page.appendChild(text('ZAMBEZI EXCHANGE', 'Caps', { color: HEX.emerald400, name: 'Wordmark' }));
  page.appendChild(
    text('Verified last-minute capacity for Victoria Falls.', 'Display', {
      color: HEX.white,
      width: 620,
      name: 'Title',
    }),
  );
  page.appendChild(
    text(
      'Hotels, agents and activity operators trade unsold seats, and the commission is recorded as it happens. This file holds the editable design system and the seller-side MVP screens at 390 px.',
      'Body',
      { color: HEX.silver300, width: 620, name: 'Intro' },
    ),
  );
  page.appendChild(
    text('Design file · MVP · December 2026 · All data is fake', 'Small', {
      color: HEX.silver400,
      name: 'Meta',
    }),
  );

  const legend = makeFrame('Legend', 620, { dir: 'HORIZONTAL', gap: 12, wrap: true });
  ['Foundations', 'Screens', 'Components'].forEach(function (n) {
    const tag = makeFrame(n, 150, {
      dir: 'HORIZONTAL',
      height: 36,
      radius: 8,
      center: true,
      stroke: HEX.navy700,
    });
    tag.appendChild(text(n, 'Button Small', { color: HEX.silver300, name: n }));
    legend.appendChild(tag);
  });
  page.appendChild(legend);
  return page;
}

function foundations() {
  const page = makeFrame('Foundations', 1100, { bg: HEX.white, pad: 64, gap: 40 });
  page.appendChild(text('Foundations', 'Display', { name: 'Page title' }));
  page.appendChild(
    text('Colour, type and parts used by every screen. Change a style here and the screens follow.', 'Body', {
      width: 720,
    }),
  );

  const colourSection = makeFrame('Colour', 972, { gap: 16 });
  colourSection.appendChild(text('Colour', 'H2'));
  const swatches = makeFrame('Swatches', 972, { dir: 'HORIZONTAL', gap: 16, wrap: true });
  [
    ['Navy 950', HEX.navy950],
    ['Navy 900', HEX.navy900],
    ['Navy 800', HEX.navy800],
    ['Navy 700', HEX.navy700],
    ['Navy 600', HEX.navy600],
    ['Emerald 700', HEX.emerald700],
    ['Emerald 600', HEX.emerald600],
    ['Emerald 500', HEX.emerald500],
    ['Emerald 400', HEX.emerald400],
    ['Silver 400', HEX.silver400],
    ['Silver 300', HEX.silver300],
    ['Silver 200', HEX.silver200],
    ['Silver 100', HEX.silver100],
    ['Silver 50', HEX.silver50],
  ].forEach(function (pair) {
    const cell = makeFrame(pair[0], 176, { gap: 8 });
    const box = makeFrame(pair[0] + ' swatch', 176, {
      height: 72,
      bg: pair[1],
      radius: 8,
      stroke: HEX.silver200,
    });
    cell.appendChild(box);
    cell.appendChild(text(pair[0], 'Strong', { name: 'Swatch name' }));
    cell.appendChild(text(pair[1].toUpperCase(), 'Small', { name: 'Swatch hex' }));
    swatches.appendChild(cell);
  });
  colourSection.appendChild(swatches);
  page.appendChild(colourSection);

  const typeSection = makeFrame('Type', 972, { gap: 16 });
  typeSection.appendChild(text('Type — Inter', 'H2'));
  [
    ['Display / 32 Semi Bold', 'Display', 'Unsold seats, sold before they spoil.'],
    ['H1 / 24 Semi Bold', 'H1', 'Commission statement'],
    ['H2 / 18 Semi Bold', 'H2', 'December 2026'],
    ['H3 / 16 Semi Bold', 'H3', 'FAKE — Sunset Cruise (DEMO)'],
    ['Body / 15 Regular', 'Body', 'Seats are not held. The supplier confirms first.'],
    ['Small / 13 Regular', 'Small', 'Names, prices and commissions are fake.'],
    ['Caps / 11 Semi Bold', 'Caps', 'HOTEL / AGENT'],
  ].forEach(function (row) {
    const line = makeFrame(row[0], 972, {
      dir: 'HORIZONTAL',
      gap: 24,
      counterAlign: 'CENTER',
      pb: 12,
    });
    const label = makeFrame(row[0] + ' label', 210, {});
    label.appendChild(text(row[0], 'Small', { width: 210, name: 'Style label' }));
    line.appendChild(label);
    line.appendChild(text(row[2], row[1], { width: 700, name: row[1] + ' sample' }));
    typeSection.appendChild(line);
    typeSection.appendChild(divider(972));
  });
  page.appendChild(typeSection);

  const partsSection = makeFrame('Parts', 972, { gap: 16 });
  partsSection.appendChild(text('Buttons and chips', 'H2'));
  const partsRow = makeFrame('Parts row', 972, { dir: 'HORIZONTAL', gap: 12, wrap: true });
  partsRow.appendChild(button('Request seats', 'primary', 160));
  partsRow.appendChild(button('My requests', 'secondary', 120));
  partsRow.appendChild(button('Disabled', 'disabled', 110));
  partsRow.appendChild(chip('Verified', 'verified'));
  partsRow.appendChild(chip('Pending', 'pending'));
  partsRow.appendChild(chip('Accepted', 'accepted'));
  partsRow.appendChild(chip('Paid', 'paid'));
  partsRow.appendChild(chip('Owed', 'owed'));
  partsRow.appendChild(chip('New', 'new'));
  partsSection.appendChild(partsRow);
  page.appendChild(partsSection);

  return page;
}

function componentsPage() {
  const page = makeFrame('Components', 1100, { bg: HEX.white, pad: 64, gap: 40 });
  page.appendChild(text('Components', 'Display', { name: 'Page title' }));
  page.appendChild(
    text(
      'Parts to reuse. Each group is a frame with auto layout; copy it or make it a component when you are ready.',
      'Body',
      { width: 720 },
    ),
  );

  const comp = makeFrame('Component library', 972, { dir: 'HORIZONTAL', gap: 32 });
  const colA = makeFrame('Column A', 390, { gap: 16 });
  colA.appendChild(text('Header (390 wide)', 'H3'));
  colA.appendChild(appHeader(1));
  colA.appendChild(text('Card', 'H3'));
  const sampleCard = card('Card sample', 358, { gap: 8 });
  sampleCard.appendChild(text('YOUR ORGANISATION', 'Caps'));
  sampleCard.appendChild(text('FAKE — Ilala Front Desk (DEMO)', 'H3', { width: 318 }));
  sampleCard.appendChild(text('Hotel / agent', 'Body', { width: 318 }));
  colA.appendChild(sampleCard);

  const colB = makeFrame('Column B', 260, { gap: 16 });
  colB.appendChild(text('Buttons', 'H3'));
  colB.appendChild(button('Send request', 'primary', 240));
  colB.appendChild(button('Withdraw request', 'secondary', 200));
  colB.appendChild(text('Input', 'H3'));
  colB.appendChild(field('Guest name', 'DEMO Guest — Grace Ncube', 260));

  const colC = makeFrame('Column C', 290, { gap: 16 });
  colC.appendChild(text('Chips', 'H3'));
  const chipRow = makeFrame('Chips', 290, { dir: 'HORIZONTAL', gap: 8, wrap: true });
  ['Verified', 'Pending', 'Accepted', 'Paid', 'Owed', 'New'].forEach(function (name) {
    chipRow.appendChild(chip(name, name.toLowerCase()));
  });
  colC.appendChild(chipRow);
  colC.appendChild(text('Notification', 'H3'));
  const note = makeFrame('Notification sample', 290, {
    bg: HEX.emerald50,
    radius: 12,
    pad: 16,
    gap: 4,
    stroke: HEX.emerald100,
  });
  note.appendChild(text('Booking confirmed', 'Strong'));
  note.appendChild(text('FAKE — Sunset Cruise (DEMO) · 2 seats', 'Body', { width: 258 }));
  note.appendChild(text('10 Dec, 13:05', 'Small'));
  colC.appendChild(note);

  comp.appendChild(colA);
  comp.appendChild(colB);
  comp.appendChild(colC);
  page.appendChild(comp);
  return page;
}

// ---------------------------------------------------------------- run

async function main() {
  const fonts = [FONT.regular, FONT.medium, FONT.semibold, FONT.bold];
  for (const f of fonts) {
    await figma.loadFontAsync(f);
  }

  buildStyles();

  const coverPage = figma.currentPage;
  coverPage.name = 'Cover';
  coverPage.backgrounds = [solid(HEX.white)];
  coverPage.appendChild(cover());

  figma.currentPage = figma.createPage();
  figma.currentPage.name = 'Foundations';
  figma.currentPage.backgrounds = [solid(HEX.white)];
  figma.currentPage.appendChild(foundations());

  figma.currentPage = figma.createPage();
  figma.currentPage.name = 'Screens';
  figma.currentPage.backgrounds = [solid(HEX.silver100)];
  const screens = [login(), dashboard(), market(), requestForm(), requests(), statement(), updates()];
  let x = 0;
  screens.forEach(function (s) {
    figma.currentPage.appendChild(s);
    s.x = x;
    s.y = 0;
    x += 390 + 40;
  });

  figma.currentPage = figma.createPage();
  figma.currentPage.name = 'Components';
  figma.currentPage.backgrounds = [solid(HEX.white)];
  figma.currentPage.appendChild(componentsPage());

  figma.currentPage = figma.root.children.find(function (p) {
    return p.name === 'Screens';
  });

  figma.notify('Zambezi Exchange: 5 pages, 7 screens, 15 colour styles and 15 text styles added.');
  figma.closePlugin();
}

main().catch(function (err) {
  figma.notify('Plugin error: ' + err.message, { error: true, timeout: 10000 });
  figma.closePlugin();
});
