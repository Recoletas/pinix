// One selected local Qwen2.5 1.5B Instruct run, 2026-12-28. The author supplied
// the three search terms. The proposed dialogue is an editing example, not
// part of the sample, and the recording never gets adopted into the draft.
export const exerciseLine = {
  question: '李维德今年多大？上次他们去找他的时候，他出生了吗？',
  tool: 'find_in_book',
  query: '多大|十一|四十年前',
  quotes: [
    '“小伙子，你今年多大了？”',
    '“十一。”',
    '“那就对了。四十年前他们去找你的时候，确实还没有你。”',
  ],
  answer: '李维德今年十一岁，上次他们去找他的时候，他还没有出生。',
}

// Editable requests for the phone. Showing a cue never submits a request.
export const prompts = {
  short: '写一篇悬疑短篇，让邮差来讲。退休这天，有人来领他四十年前没送出去的那封信。来人只有十一岁。',
  ask: '温斯顿一眼就认出了收信人。我想让读者比李维德早半页猜到。能在哪儿埋个伏笔？',
  trial: '保留压平邮票的动作。只添一笔，让人看出温斯顿在拖延时间。',
}

export const phrases = {
  trial: '他把邮票贴好，又用拇指甲仔细压平四个角。',
  review: '李维德把钟放下的时候，他正要伸舌头去舔它。',
  bell: '接着是第二声，第三声。',
  desk: '“退回来的理由是查无此人。”',
}
