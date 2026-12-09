import type { Word } from '../../shared/types';

// Sample words for demo mode (VITE_DEMO=1 or ?demo in the URL). Nothing is sent to Notion.
let n = 0;
const W = (id: string, hz: string, py: string, en: string, topics: string[], status: Word['status'], box: number | null, nextReview: string | null, pos = 'noun', mw = '', ex = '', exPy = '', exEn = '', partners: string[] = []): Word =>
  ({ id, hz, py, en, pos, mw, ex, exPy, exEn, topics, status, box, nextReview, timesKnown: 0, timesForgot: (n * 7) % 4, lessons: [['S5', 'S6', 'S7', 'I3'][n % 4]], created: new Date(Date.UTC(2026, 8, 1 + n++)).toISOString(), partners });

export const DEMO_WORDS: Word[] = [
  W('d1', '茶', 'chá', 'tea', ['Food'], 'Learning', 3, '2020-01-01', 'noun', '杯 bēi', '我喜欢喝茶。', 'Wǒ xǐhuan hē chá.', 'I like drinking tea.'),
  W('d2', '饺子', 'jiǎozi', 'dumplings', ['Food'], 'New', 0, null, 'noun', '个 gè', '我们一起包饺子吧！', 'Wǒmen yìqǐ bāo jiǎozi ba!', 'Let’s make dumplings together!'),
  W('d3', '喝', 'hē', 'to drink', ['Food'], 'Learning', 2, '2020-01-01', 'verb', '', '你想喝什么？', 'Nǐ xiǎng hē shénme?', 'What would you like to drink?', ['d1']),
  W('d4', '米饭', 'mǐfàn', 'cooked rice', ['Food'], 'New', 0, null, 'noun', '碗 wǎn', '我要一碗米饭。', 'Wǒ yào yì wǎn mǐfàn.', 'I’d like a bowl of rice.'),
  W('d5', '水果', 'shuǐguǒ', 'fruit', ['Food'], 'Known', 4, '2020-01-01', 'noun', '种 zhǒng', '多吃水果对身体好。', 'Duō chī shuǐguǒ duì shēntǐ hǎo.', 'Eating more fruit is good for you.'),
  W('d6', '好吃', 'hǎochī', 'delicious', ['Food'], 'New', 0, null, 'adjective', '', '这家的面条很好吃。', 'Zhè jiā de miàntiáo hěn hǎochī.', 'The noodles here are delicious.'),
  W('d7', '你好', 'nǐ hǎo', 'hello', ['Greetings'], 'Known', 5, '2099-01-01', 'set expression', '', '你好，我叫小明。', 'Nǐ hǎo, wǒ jiào Xiǎomíng.', 'Hello, my name is Xiaoming.'),
  W('d8', '妈妈', 'māma', 'mum', ['Family'], 'Learning', 1, '2020-01-01', 'noun', '', '我妈妈是老师。', 'Wǒ māma shì lǎoshī.', 'My mum is a teacher.'),
  W('d9', '早上', 'zǎoshang', 'morning', ['Time'], 'New', 0, null, 'noun', '', '我早上喝咖啡。', 'Wǒ zǎoshang hē kāfēi.', 'I drink coffee in the morning.'),
  W('d10', '超市', 'chāoshì', 'supermarket', ['Places'], 'New', 0, null, 'noun', '家 jiā', '超市在哪儿？', 'Chāoshì zài nǎr?', 'Where is the supermarket?'),
  W('d11', '吃', 'chī', 'to eat', ['Food'], 'Learning', 1, '2020-01-01', 'verb', '', '我们吃饭吧。', 'Wǒmen chī fàn ba.', 'Let’s eat.', ['d2']),
  W('d12', '坐', 'zuò', 'to sit; to take (transport)', ['Daily Life'], 'New', 0, null, 'verb', '', '我坐公共汽车。', 'Wǒ zuò gōnggòng qìchē.', 'I take the bus.', ['d13']),
  W('d13', '公共汽车', 'gōnggòng qìchē', 'bus', ['Daily Life'], 'New', 0, null, 'noun', '辆 liàng'),
  W('d14', '看', 'kàn', 'to watch; to look', ['Daily Life'], 'Known', 4, '2099-01-01', 'verb', '', '我们看电影吧。', 'Wǒmen kàn diànyǐng ba.', 'Let’s watch a movie.', ['d15']),
  W('d15', '电影', 'diànyǐng', 'movie', ['Daily Life'], 'Learning', 2, '2099-01-01', 'noun', '部 bù'),
  W('d16', '名片', 'míngpiàn', 'business card', ['Work'], 'New', null, null, 'noun', '张 zhāng'),
  W('d17', '请多指教', 'qǐng duō zhǐjiào', 'please guide me (polite, when meeting)', ['Greetings', 'Work'], 'Learning', 1, '2020-01-01', 'set expression'),
  W('d18', '我', 'wǒ', 'I, me', ['Greetings'], 'Known', 5, '2099-01-01', 'pronoun'),
  W('d19', '还是', 'háishi', 'or (in questions offering a choice)', ['Daily Life'], 'Learning', 2, '2020-01-01', 'conjunction'),
  W('d20', '先生', 'xiānsheng', 'Mr., sir', ['Greetings', 'People'], 'Known', 4, '2099-01-01', 'noun'),
];

import type { Sentence } from '../../shared/types';
const S = (id: string, type: Sentence['type'], hz: string, py: string, en: string, tokens: string[], distractors: string[], focus = '', answerIds: string[] = [], topics = ['Food']): Sentence =>
  ({ id, hz, py, en, type, tokens, distractors, focus, grammar: '', topics, status: 'New', answerIds });

export const DEMO_SENTENCES: Sentence[] = [
  S('s1', 'Statement', '我喝茶。', 'Wǒ hē chá.', 'I drink tea.', ['我', '喝', '茶', '。'], ['咖啡', '吃'], '茶'),
  S('s2', 'Question', '你喝什么？', 'Nǐ hē shénme?', 'What do you drink?', ['你', '喝', '什么', '？'], ['吗', '哪儿'], '什么', ['s1']),
  S('s3', 'Statement', '我要一碗米饭。', 'Wǒ yào yì wǎn mǐfàn.', 'I’d like a bowl of rice.', ['我', '要', '一碗', '米饭', '。'], ['面条'], '一碗米饭'),
  S('s4', 'Question', '你要什么？', 'Nǐ yào shénme?', 'What would you like?', ['你', '要', '什么', '？'], ['吗'], '什么', ['s3']),
  S('s5', 'Statement', '他们都吃饺子。', 'Tāmen dōu chī jiǎozi.', 'They all eat dumplings.', ['他们', '都', '吃', '饺子', '。'], ['也'], '饺子'),
  { ...S('s6', 'Statement', '明天我去学校。', 'Míngtiān wǒ qù xuéxiào.', 'Tomorrow I’m going to school.', ['明天', '我', '去', '学校', '。'], []), alts: ['我明天去学校'] },
  S('s7', 'Statement', '我吃了饭。', 'Wǒ chī le fàn.', 'I’ve eaten.', ['我', '吃', '了', '饭', '。'], []),
];
