<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { POLICIES, EFFECTIVE } from '../content/policy'
import Icon from '../components/Icon.vue'

/** 공개 페이지 #/terms · #/privacy (로그인 없이 열림, 플레이 콘솔 개인정보처리방침 주소로 사용) */
const props = defineProps({ doc: { type: String, default: 'privacy' } })
const router = useRouter()
const page = computed(() => POLICIES[props.doc] ?? POLICIES.privacy)
const title = computed(() => (props.doc === 'terms' ? '이용약관' : '개인정보처리방침'))

function goBack() {
  if (window.history.state?.back) router.back()
  else router.push('/settings')
}
</script>

<template>
  <div class="screen">
    <header class="screen-head">
      <button class="icon-btn" aria-label="뒤로" @click="goBack"><Icon name="back" /></button>
      <h1 class="brand">{{ title }}</h1>
    </header>
    <article class="panel doc">
      <p class="muted lead">겜돌이 월드 (Gamdori World) · 시행일 {{ EFFECTIVE }}</p>
      <section v-for="b in page.blocks" :key="b.h">
        <h2>{{ b.h }}</h2>
        <p v-if="b.p">{{ b.p }}</p>
        <ul v-if="b.list"><li v-for="x in b.list" :key="x">{{ x }}</li></ul>
        <table v-if="b.table">
          <thead><tr><th v-for="c in b.table[0]" :key="c">{{ c }}</th></tr></thead>
          <tbody><tr v-for="r in b.table.slice(1)" :key="r[0]"><td v-for="c in r" :key="c">{{ c }}</td></tr></tbody>
        </table>
      </section>
    </article>
  </div>
</template>

<style scoped>
.doc { padding: 18px 16px; font-size: 14px; line-height: 1.7; }
.lead { margin: 0 0 8px; font-size: 13px; }
h2 { margin: 16px 0 4px; font-size: 15px; }
p, ul { margin: 0; }
ul { padding-left: 20px; }
table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 13px; }
th, td { border: 1px solid var(--line-soft); padding: 6px 8px; text-align: left; vertical-align: top; }
</style>
