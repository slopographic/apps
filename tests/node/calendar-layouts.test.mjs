// Covers: calendar-maker/js/layouts/common.js, calendar-maker/js/layouts/year.js, calendar-maker/js/layouts/planner.js,
// calendar-maker/js/layouts/week.js, calendar-maker/js/layouts/month.js, calendar-maker/js/layouts/list.js, calendar-maker/js/core/design.js
// What a printed page must always say: its year, whole dates, the same week number everywhere, words in the right form.
// Run with: node --test tests/node/calendar-layouts.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Build = require('../../calendar-maker/js/layouts/build.js');

const design = (more) => Design.normalize({ year: 2027, art: '', ...more });
const pages = (more, lang = 'en-GB', days = new Map(), env = {}) => Build.pages(design(more), { lang, days, ...env });
const texts = (p) => p.page.ops.filter((o) => o.t === 'text');
const words = (p) => texts(p).map((o) => o.s);

test('year, planner and wall planner pages say their year beside a title, however long', () => {
  for (const layout of ['year', 'planner', 'linear']) for (const paper of ['A4', 'A6']) {
    for (const title of ['The Smiths', 'The Smiths and the Joneses of Little Puddleton on the Marsh, their family year']) {
      const both = pages({ layout, paper, title, count: 24, perPage: 12 });
      assert.equal(both.length, 2);
      both.forEach((p, i) => assert.ok(words(p).some((s) => /^The Smiths/.test(s) && s.endsWith(String(2027 + i))), `${layout} ${paper}: ${words(p)[0]}`));
      assert.ok(both[1].label.includes('2028'));
    }
    assert.ok(words(pages({ layout, paper, title: 'Our 2027' })[0]).includes('Our 2027'), 'not twice');
    assert.ok(words(pages({ layout, paper })[0]).includes('2027'));
  }
});

test('a week page heads each day with its whole weekday and date, on any paper, in any language, at any size', () => {
  const second = (k) => 'Second ' + k.slice(5);
  for (const lang of ['en-GB', 'fi-FI', 'pt-BR', 'de-DE', 'ja-JP']) for (const orient of ['portrait', 'landscape']) for (const paper of ['A4', 'A6']) {
    for (const more of [{}, { text: 'l' }, { numberSize: 220 }]) {
      const list = pages({ layout: 'week', start: 9, count: 1, orient, paper, ...more }, lang, new Map(), { second });
      const date = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date('2027-09-15T12:00:00Z'));
      const on = list.flatMap(texts).filter((o) => o.s.endsWith(' ' + date));
      assert.ok(on.length >= 1, `${lang} ${orient} ${paper} ${JSON.stringify(more)}`);
      assert.ok(list.flatMap(words).every((s) => !s.includes('…')));
      assert.ok(on[0].size >= 1.4, 'readable: ' + on[0].size);
      assert.equal(new Set(list.flatMap(texts).filter((o) => o.bold && o.s.includes(' ')).map((o) => o.size)).size, 1, 'one size in every box');
    }
  }
});

test('the week of 1 January is US week 1 on month and week pages, whatever day weeks start on; no number when they are off', () => {
  for (const year of [2026, 2027, 2028, 2029, 2033]) for (const weekStart of [0, 1, 6]) {
    const [week] = pages({ year, layout: 'week', weekStart, weekNums: 'us', count: 1 });
    const jan = new Date(Date.UTC(year, 0, 1)).getUTCDay(), column = (jan - weekStart + 7) % 7;
    // the week shown belongs to the US week that holds its middle day: with 1 January late in it, still the old year's
    const mid = new Date(Date.UTC(year, 0, 1 - column + 3)), sunday = new Date(Date.UTC(year, 0, 1 - jan));
    if (mid < sunday) continue;
    const number = mid - sunday < 7 * 864e5 ? 1 : 2;
    assert.ok(words(week).includes('#' + number), `${year} from ${weekStart}: ${words(week).filter((s) => s[0] === '#')}`);
    const [month] = pages({ year, weekStart, weekNums: 'us', count: 1, mini: false, adjacent: false });
    const numbers = texts(month).filter((o) => /^\d+$/.test(o.s)), left = Math.min(...numbers.map((o) => o.x));
    assert.deepEqual(numbers.filter((o) => o.x === left).slice(0, 3).map((o) => +o.s), [number, number + 1, number + 2], `${year} from ${weekStart}`);
  }
  const off = pages({ layout: 'week', count: 1 });
  assert.ok(off.every((p) => words(p).every((s) => !s.includes('#')) && !p.label.includes('#')));
  assert.ok(words(pages({ layout: 'week', count: 1, weekNums: 'iso' })[0]).includes('#53'));
});

test('looking at the weeks does not cut a two-year calendar down to one', () => {
  const week = design({ layout: 'week', count: 24 });
  assert.equal(Build.pages(week, { lang: 'en-GB', days: new Map() }).length, 53);
  assert.equal(Design.normalize({ ...week, layout: 'month' }).count, 24);
  assert.ok(Build.range(week).to < '2028-03-01');
});

test('text size and the size of the dates change the names in the month and planner too, and Large is never smaller', () => {
  const days = new Map([['2027-01-06', { off: true, moon: null, list: [{ text: 'Easter', kind: 'public', color: '' }] }]]);
  for (const layout of ['month', 'planner']) for (const paper of ['A4', 'A3', 'slim']) {
    const size = (more) => { const all = texts(pages({ layout, paper, mini: false, adjacent: false, ...more }, 'en-GB', days)[0]); return ['6', 'Easter'].map((s) => all.find((o) => o.s === s).size); };
    const [s, m, l] = ['s', 'm', 'l'].map((text) => size({ text })), [small, big] = [60, 160].map((numberSize) => size({ numberSize }));
    for (const i of [0, 1]) {
      assert.ok(s[i] < m[i] && m[i] < l[i], `${layout} ${paper} text: ${[s[i], m[i], l[i]]}`);
      assert.ok(small[i] < m[i] && m[i] < big[i], `${layout} ${paper} dates: ${[small[i], m[i], big[i]]}`);
    }
  }
});

test('the planner and wall planner carry the artwork or the photo along their top, at the size asked for', () => {
  const picture = (more, env) => { const [p] = pages({ art: 'mountains', ...more }, 'en-GB', new Map(), env); return p.page.ops.find((o) => o.t === 'clip' || o.t === 'image'); };
  for (const layout of ['planner', 'linear', 'year']) {
    const strip = picture({ layout }), large = picture({ layout, picture: 150 });
    assert.ok(strip && strip.w >= 297 * 0.7 && strip.h > 15 && strip.y <= 0, layout);
    assert.ok(large.h > strip.h * 1.3);
    assert.equal(picture({ layout, art: '' }), undefined);
    const asked = [], photo = (i) => { asked.push(i); return { url: 'data:,' + i }; };
    assert.equal(picture({ layout, photo: 'top' }, { photo }).t, 'image', layout);
    const list = pages({ layout, art: 'mountains', photo: 'left', perPage: 3 }, 'en-GB', new Map(), { photo: (i) => (i > 2 ? null : { url: 'data:,' + i }) });
    assert.equal(list[0].page.ops.find((o) => o.t === 'image').ref.url, 'data:,0');
  }
});

test('the planner puts as many months on a page as can be read, and no month is stretched over the last page', () => {
  const sizes = (more) => pages({ layout: 'planner', ...more }).map((p) => words(p).filter((s) => s === '28').length);
  assert.deepEqual(sizes({}), [12]);
  assert.deepEqual(sizes({ paper: 'letter' }), [12]);
  assert.deepEqual(sizes({ orient: 'portrait' }), [6, 6]);
  assert.deepEqual(sizes({ paper: 'A5', orient: 'portrait' }), [6, 6]);
  assert.deepEqual(sizes({ paper: 'A6', orient: 'portrait' }), [4, 4, 4]);
  assert.deepEqual(sizes({ count: 13 }), [7, 6]);
  assert.deepEqual(sizes({ count: 13, perPage: 3 }), [3, 3, 3, 2, 2]);
  const row = (p) => { const days = texts(p).filter((o) => o.s === '1').map((o) => o.y).sort((a, b) => a - b); return days[1] - days[0]; };
  const wall = pages({ layout: 'linear', count: 13 });
  assert.equal(wall.length, 2);
  assert.ok(row(wall[1]) / row(wall[0]) < 1.25, 'rows of one height on both pages');
  assert.deepEqual(wall.map((p) => p.label), ['2027', '2027–2028']);
});

test('names, numbers and the week number keep clear of the flowers in the corners', () => {
  const red = (n) => new Map(Array.from({ length: n }, (_, i) => [`2027-${String(1 + (i % 12)).padStart(2, '0')}-${String(2 + ((i * 5) % 26)).padStart(2, '0')}`, { off: true, moon: null, list: [{ text: 'Holiday ' + i, kind: 'public', color: '' }] }]));
  const flowers = { art: 'flowers', artPlace: 'corners', weekNums: 'iso', title: 'The Smiths' };
  for (const layout of ['year', 'linear', 'planner', 'list', 'week', 'month', 'birthday']) for (const paper of ['A4', 'A5', 'A6']) for (const orient of ['portrait', 'landscape']) for (const lang of ['en-GB', 'ar-EG']) for (const header of ['centered', 'classic']) {
    for (const p of pages({ layout, paper, orient, header, ...flowers }, lang, red(40)).slice(0, 3)) {
      const { w, h } = p.page, short = Math.min(w, h), id = `${layout} ${paper} ${orient} ${lang} ${header}`;
      for (const o of texts(p)) {
        const wide = o.size * 0.45 * o.s.length, x = o.align === 'right' ? o.x - wide : o.align === 'center' ? o.x - wide / 2 : o.x;
        // the large flower in the lower left corner, and the one in the upper right
        assert.ok(x > short * 0.13 || o.y < h - short * 0.165, `${id}: ${o.s} at ${o.x}, ${o.y}`);
        assert.ok(x + wide < w - short * 0.12 || o.y - o.size * 0.7 > short * 0.14, `${id}: ${o.s} at ${o.x}, ${o.y}`);
      }
    }
  }
  const mountains = pages({ art: 'mountains', artPlace: 'corners' })[0].page.ops.find((o) => o.t === 'clip');
  assert.ok(mountains.h < 297 / 2, 'artwork that has no corners is a picture above the days, not behind them');
});

test('dates as large as they go stay clear of moons, dots, week numbers and the date in another calendar', () => {
  const days = new Map(Array.from({ length: 28 }, (_, i) => ['2027-01-' + String(i + 1).padStart(2, '0'), { off: false, moon: i % 4, list: [{ text: 'Name' + i, kind: 'faith', color: '' }] }]));
  for (const numberSize of [100, 130, 160, 220]) for (const text of ['s', 'l']) for (const art of ['', 'sea']) {
    const wall = pages({ layout: 'linear', numberSize, text, art, legend: false, theme: 'clean' }, 'en-GB', days)[0];
    for (const c of wall.page.ops.filter((o) => o.t === 'circle')) for (const o of texts(wall).filter((t) => /^\d+$/.test(t.s))) {
      if (Math.abs(o.x - c.cx) < 2.5) assert.ok(c.cy - c.r >= o.y - 0.01 || c.cy + c.r <= o.y - o.size * 0.7, `linear ${numberSize} ${text}: ${o.s}`);
    }
    const month = pages({ numberSize, text, art, mini: false, adjacent: false, weekNums: 'iso' }, 'de-DE', days, { second: () => '1 Jum. II' })[0], all = texts(month);
    for (const o of all.filter((t) => t.s.startsWith('1 J') || t.s.endsWith('…'))) {
      const number = all.find((t) => /^\d+$/.test(t.s) && t.x < o.x && o.x - t.x < 30 && Math.abs(t.y - o.y) < 12 && t.size >= o.size && t.bold !== undefined && o.x - t.x > 15);
      if (number) assert.ok(number.x + number.size * 0.55 * number.s.length <= o.x - o.size * 0.5 * 4, `month ${numberSize}: ${number.s}`);
    }
  }
  const monday = new Map([['2027-05-17', { off: true, moon: null, list: [{ text: 'Pfingstmontag', kind: 'public', color: '' }] }]]);
  const plan = texts(pages({ layout: 'planner', numberSize: 130, weekNums: 'iso' }, 'de-DE', monday)[0]), name = plan.find((o) => o.s.startsWith('Pfingst')), week = plan.find((o) => o.s === '20' && !o.bold);
  assert.ok(name.x + name.size * 0.5 * name.s.length <= week.x - week.size, 'the name ends before the week number');
});
