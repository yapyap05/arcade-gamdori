<script setup>
import { computed } from 'vue'
import { POLICIES, EFFECTIVE } from '../content/policy'

/** 약관 보기 시트 (아래에서 올라옴). v-model:doc = 'terms' | 'privacy', 닫으면 'close' */
const props = defineProps({ doc: { type: String, default: 'privacy' } })
const emit = defineEmits(['update:doc', 'close'])
const page = computed(() => POLICIES[props.doc] ?? POLICIES.privacy)
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="policy-title">
        <h2 id="policy-title">{{ page.title }}</h2>
        <div class="doc-tabs" role="tablist">
          <button type="button" role="tab" :aria-selected="doc === 'terms'" :class="{ on: doc === 'terms' }" @click="emit('update:doc', 'terms')">이용약관</button>
          <button type="button" role="tab" :aria-selected="doc === 'privacy'" :class="{ on: doc === 'privacy' }" @click="emit('update:doc', 'privacy')">개인정보</button>
        </div>
        <div class="doc">
          <section v-for="b in page.blocks" :key="b.h">
            <h3>{{ b.h }}</h3>
            <p v-if="b.p">{{ b.p }}</p>
            <ul v-if="b.list"><li v-for="x in b.list" :key="x">{{ x }}</li></ul>
            <table v-if="b.table">
              <thead><tr><th v-for="c in b.table[0]" :key="c">{{ c }}</th></tr></thead>
              <tbody><tr v-for="r in b.table.slice(1)" :key="r[0]"><td v-for="c in r" :key="c">{{ c }}</td></tr></tbody>
            </table>
          </section>
          <p class="muted eff">시행일 {{ EFFECTIVE }}</p>
        </div>
        <button type="button" class="btn btn-primary ok" @click="emit('close')">확인</button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: 60; display: flex; align-items: flex-end; justify-content: center; padding: 12px; background: var(--scrim); }
.sheet {
  width: min(440px, 100%); max-height: min(640px, 90dvh); display: flex; flex-direction: column; gap: 12px; padding: 20px 16px;
  border-radius: var(--r-lg); background: var(--surface); color: var(--text); border: var(--bw) solid var(--bc); box-shadow: var(--sh);
}
h2 { margin: 0; text-align: center; font-family: var(--font-display); font-weight: var(--display-weight); font-size: 19px; }
.doc-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.doc-tabs button { height: 36px; border-radius: 10px; border: var(--bw) solid var(--line-soft); background: var(--bg); color: var(--muted); font-weight: 700; font-size: 13px; }
.doc-tabs button.on { border-color: var(--bc); background: var(--surface); color: var(--text); }
.doc { overflow: auto; padding: 12px; border: 1px solid var(--line-soft); border-radius: 12px; font-size: 13px; line-height: 1.65; text-align: left; }
h3 { margin: 12px 0 2px; font-size: 13.5px; }
section:first-child h3 { margin-top: 0; }
p, ul { margin: 0; }
ul { padding-left: 18px; }
table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 12.5px; }
th, td { border: 1px solid var(--line-soft); padding: 5px 6px; text-align: left; vertical-align: top; }
.eff { margin-top: 12px; font-size: 12px; }
.ok { height: 50px; }
</style>
