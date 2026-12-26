<script setup>
import { record, study, observing } from './readingStudy'
</script>
<template>
  <section class="section stack" v-if="record || $route.query.study === '1'">
    <h3>试读记录</h3>
    <small
      >本机汇总阅读、偏好操作和定制短篇次数，不记录书名或正文，不上传。临时阅读或暂停学习时停止统计。</small
    >
    <button v-if="!record" class="subtle" @click="study(true)">开始本机试读记录</button>
    <template v-else>
      <small v-if="!observing">记录已暂停</small>
      <dl>
        <dt>推荐首篇打开 / 到访</dt>
        <dd>{{ record.lead || 0 }} / {{ record.visits || 0 }}</dd>
        <dt>从选读到首次打开</dt>
        <dd>{{ record.first == null ? '—' : record.first + ' 秒' }}</dd>
        <dt>到达章末 / 打开</dt>
        <dd>{{ record.ends || 0 }} / {{ record.opens || 0 }}</dd>
        <dt>读完首章且读过中段</dt>
        <dd>{{ record.firstChapter || 0 }} 次</dd>
        <dt>主动多看 / 少看</dt>
        <dd>{{ record.more || 0 }} / {{ record.less || 0 }}</dd>
        <dt>读至章末的前台时间</dt>
        <dd>{{ record.seconds || 0 }} 秒</dd>
        <dt>章末有接读 / 接读打开</dt>
        <dd>{{ record.offers || 0 }} / {{ record.branch || 0 }}</dd>
        <dt>接读后到达文末</dt>
        <dd>{{ record.continued || 0 }} 次 · {{ record.continuedSeconds || 0 }} 秒</dd>
        <dt>关注后满意 / 已评价</dt>
        <dd>{{ record.liked || 0 }} / {{ record.rated || 0 }}</dd>
        <dt>重读收藏 / 追更</dt>
        <dd>{{ record.saved || 0 }} / {{ record.updated || 0 }}</dd>
        <dt>生成短篇 / 保留</dt>
        <dd>{{ record.generated || 0 }} / {{ record.kept || 0 }}</dd>
        <dt>再次打开已读短篇</dt>
        <dd>{{ record.reopened || 0 }} 次</dd>
        <dt>次日回访</dt>
        <dd>{{ record.returned ? '有' : '—' }}</dd>
      </dl>
      <button class="quiet" @click="study(false)">结束并清除试读记录</button>
    </template>
  </section>
</template>
<style scoped>
dl {
  display: grid;
  grid-template-columns: 1fr auto;
  line-height: 2;
  font-size: 14px;
}
dd {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
