import type { BookText, BooksResponse, Pattern, TextDetail } from '../../shared/books';

// Sample texts and grammar for demo mode. Nothing is sent to Notion.
const T = (id: string, course: string, lesson: number | null, zh: string, status: BookText['status'] = 'Not started', patterns: string[] = []): BookText => ({
  id, title: `${course}${lesson ? ' ' + lesson : ''} · ${zh}`, zh, course, lesson, code: course[0] + (lesson ?? ''), type: 'Dialogue', status, topics: [], vocab: [], patterns,
});

const texts: BookText[] = [
  T('t-i6', 'Integrated', 6, '去超市', 'Mastered', ['g2']), T('t-i7', 'Integrated', 7, '日期和时间'), T('t-i11', 'Integrated', 11, '去饭馆', 'Studying', ['g2']),
  T('t-s1', 'Speaking', 1, '你好！谢谢！', 'Mastered', ['g3']), T('t-s2', 'Speaking', 2, '好久不见'), T('t-s8', 'Speaking', 8, '个人信息', 'Studying', ['g1']),
  T('t-r3', 'Reading', 3, '生活里的句子', 'Not started', ['g1', 'g2']), T('t-r', 'Reading', null, '句子练习'),
  T('t-w1', 'Workplace', 1, '打招呼', 'Mastered'), T('t-w11', 'Workplace', 11, '手机和邮箱', 'Studying'), T('t-w12', 'Workplace', 12, '名片和微信', 'Studying', ['g1', 'g2', 'g3', 'g4']),
];

const patterns: Pattern[] = [
  { id: 'g1', p: 'subject + 在 + place + verb', py: 'subject + zài + place + verb', m: 'do something at / in a place', x: 'The place with 在 comes BEFORE the verb: 我在北京语言大学学习, 他在公司工作. ✗ 我学习在北京.', lessons: ['S8', 'R3', 'W12'], texts: ['t-s8', 't-r3', 't-w12'] },
  { id: 'g2', p: 'sentence + 吧', py: 'sentence + ba', m: 'let’s … / …, right? (soft ending)', x: '吧 at the end softens the sentence. Suggestion: 我们一起吃饭吧. Mild request: 我扫你吧.', lessons: ['I6', 'I11', 'R3', 'W12'], texts: ['t-i6', 't-i11', 't-r3', 't-w12'] },
  { id: 'g3', p: '请 + verb', py: 'qǐng + verb', m: 'please (do …)', x: '请 goes before the verb to make a polite request: 请进, 请稍等, 请多指教.', lessons: ['S1', 'W12'], texts: ['t-s1', 't-w12'] },
  { id: 'g4', p: 'option + 还是 + option？', py: 'option + háishi + option?', m: 'A or B? (in questions)', x: '还是 means “or” only in questions that offer a choice: 你扫我还是我扫你？ No 吗 at the end.', lessons: ['W12'], texts: ['t-w12'] },
];

export const DEMO_BOOKS: BooksResponse = { texts, patterns };

export const DEMO_TEXT: TextDetail = {
  id: 't-w12', titlePy: 'Míngpiàn hé Wēixìn', titleEn: 'Business cards and WeChat', loose: false, pinyin: [], english: [], hints: [], extras: [],
  parts: [
    { title: '1', lines: [
      { who: 'A', zh: '李先生，您好！', py: 'Lǐ xiānsheng, nín hǎo!', en: 'Hello, Mr. Li!' },
      { who: 'B', zh: '您是……？', py: 'Nín shì……?', en: 'You are…?' },
      { who: 'A', zh: '我是花海集团的大卫。', py: 'Wǒ shì Huāhǎi Jítuán de Dàwèi.', en: 'I’m David from Huahai Group.' },
      { who: 'A', zh: '这是我的名片，请多指教！', py: 'Zhè shì wǒ de míngpiàn, qǐng duō zhǐjiào!', en: 'Here’s my business card — I look forward to your guidance!' },
    ] },
    { title: '2', lines: [
      { who: 'B', zh: '好的。你扫我还是我扫你？', py: 'Hǎo de. Nǐ sǎo wǒ háishi wǒ sǎo nǐ?', en: 'Sure. Will you scan mine, or shall I scan yours?' },
      { who: 'A', zh: '我扫你吧。', py: 'Wǒ sǎo nǐ ba.', en: 'I’ll scan yours.' },
    ] },
  ],
  tip: '跟 + pessoa + 联系 = to keep in touch with someone.',
  notes: [
    { zh: '名片', rest: '(míngpiàn, business card) — in China you give and receive it with both hands.' },
    { zh: '请多指教', rest: '(qǐng duō zhǐjiào) — a courteous, modest expression used when meeting someone for the first time.' },
  ],
  notesFooter: 'Notas escritas pelo Claude',
};
