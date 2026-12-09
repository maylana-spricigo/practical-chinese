import { describe, expect, it } from 'vitest';
import { lessonCode, parseText, shelfOrder, titleZh, type Block, type BookText } from './books';

const p = (text: string, bold = false): Block => ({ type: 'paragraph', runs: [{ text, bold }] });
const li = (...runs: [string, boolean?][]): Block => ({ type: 'numbered_list_item', runs: runs.map(([text, bold]) => ({ text, bold })) });
const h2 = (text: string): Block => ({ type: 'heading_2', runs: [{ text }] });
const tog = (text: string, children: Block[]): Block => ({ type: 'heading_3', toggle: true, runs: [{ text }], children });

describe('parseText', () => {
  it('pairs dialogue lines with pinyin and English, by part', () => {
    const d = parseText('x', [
      h2('课文'),
      p('1.', true),
      p('A：李先生，您好！\nB：您是……？'),
      p('2.', true),
      p('A：您用微信吗？'),
      tog('Pinyin', [p('Míngpiàn hé Wēixìn', true), p('1.', true), p('A: Lǐ xiānsheng, nín hǎo!\nB: Nín shì……?'), p('2.', true), p('A: Nín yòng Wēixìn ma?')]),
      tog('English', [p('Business cards and WeChat', true), p('1.', true), p('A: Hello, Mr. Li!\nB: You are…?'), p('2.', true), p('A: Do you use WeChat?')]),
      { type: 'callout', icon: '✏️', runs: [{ text: 'Corrigido: 哪个 (estava 那个)' }] },
      h2('注释 · Notes'),
      li(['名片', true], [' (míngpiàn, business card) — both hands.']),
      { type: 'paragraph', runs: [{ text: 'Notas escritas pelo Claude' }] },
    ]);
    expect(d.titlePy).toBe('Míngpiàn hé Wēixìn');
    expect(d.titleEn).toBe('Business cards and WeChat');
    expect(d.loose).toBe(false);
    expect(d.parts).toHaveLength(2);
    expect(d.parts[0]).toEqual({ title: '1', lines: [
      { who: 'A', zh: '李先生，您好！', py: 'Lǐ xiānsheng, nín hǎo!', en: 'Hello, Mr. Li!' },
      { who: 'B', zh: '您是……？', py: 'Nín shì……?', en: 'You are…?' },
    ] });
    expect(d.parts[1].lines[0].en).toBe('Do you use WeChat?');
    expect(d.corrected).toBe('哪个 (estava 那个)');
    expect(d.notes).toEqual([{ zh: '名片', rest: '(míngpiàn, business card) — both hands.' }]);
    expect(d.notesFooter).toBeTruthy();
  });

  it('numbers list items, keeps hints and extra toggles, and falls back when lines do not match', () => {
    const d = parseText('y', [
      h2('课文'),
      { type: 'callout', icon: '❓', runs: [{ text: 'Try the blanks first.' }] },
      li(['他每天下课以___去跑步。']),
      li(['我喜欢看电视。']),
      tog('Sugestão de respostas', [li(['以后'])]),
      tog('Pinyin', [li(['Tā měitiān …']), li(['Wǒ xǐhuan …']), li(['extra line'])]),
      tog('English', [li(['He goes running…']), li(['I like TV.'])]),
    ]);
    expect(d.hints).toEqual(['Try the blanks first.']);
    expect(d.extras).toEqual([{ title: 'Sugestão de respostas', lines: ['1. 以后'] }]);
    expect(d.parts[0].lines.map((l) => l.zh)).toEqual(['1. 他每天下课以___去跑步。', '2. 我喜欢看电视。']);
    expect(d.parts[0].lines[1].en).toBe('2. I like TV.');
    expect(d.parts[0].lines[0].py).toBeUndefined();
    expect(d.loose).toBe(true);
    expect(d.pinyin).toHaveLength(3);
  });
});

describe('helpers', () => {
  it('codes and titles', () => {
    expect(lessonCode('Workplace', 12)).toBe('W12');
    expect(lessonCode('Reading', null)).toBe('R');
    expect(titleZh('Workplace 12 · 名片和微信')).toBe('名片和微信');
  });
  it('orders a shelf: studying, not started, mastered; then lesson', () => {
    const t = (code: string, lesson: number | null, status: BookText['status']) => ({ id: code, title: code, zh: '', course: 'Workplace', lesson, code, type: '', status, topics: [], vocab: [], patterns: [] }) as BookText;
    const list = [t('W1', 1, 'Mastered'), t('W', null, 'Not started'), t('W3', 3, 'Not started'), t('W12', 12, 'Studying'), t('W2', 2, 'Not started')];
    expect(list.sort(shelfOrder).map((x) => x.code)).toEqual(['W12', 'W2', 'W3', 'W', 'W1']);
  });
});

import { tokenize } from './books';
describe('tokenize', () => {
  const dict = new Set(['我', '在', '市场', '市场部', '工作', '请多指教', '名片', '的', '这', '是']);
  const show = (s: string) => tokenize(s, (w) => dict.has(w)).map((k) => (k.w ? `[${k.t}]` : k.t)).join('');
  it('takes the longest dictionary word', () => {
    expect(show('我在市场部工作。')).toBe('[我][在][市场部][工作]。');
  });
  it('keeps unknown characters and punctuation together as plain text', () => {
    expect(show('这是花海的名片，请多指教！')).toBe('[这][是]花海[的][名片]，[请多指教]！');
  });
});
