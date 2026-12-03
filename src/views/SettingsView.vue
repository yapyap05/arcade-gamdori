<script setup>
import { ref, computed, nextTick, onBeforeUnmount } from 'vue'
import { useThemeStore, THEMES } from '../stores/theme'
import { shareTo } from '../utils/share'
import Icon from '../components/Icon.vue'
import appVersion from '../../.version?raw' // 프로젝트 루트 .version (커밋·푸시할 때마다 올림)
import { useAuthStore } from '../stores/auth'
import { soundOn } from '../games/shared/sfx'
import { vibrateOn, autoPauseOn } from '../games/shared/prefs'

const theme = useThemeStore()
const auth = useAuthStore()
const logo = `${import.meta.env.BASE_URL}logo.png`
const version = appVersion.trim()

// 개발자에게 메일 보내기 (화면에는 주소를 보여 주지 않음)
function contactDev() {
  const to = ['kuni5458', 'naver.com'].join('@')
  const subject = encodeURIComponent(`[겜돌이 월드 ${version}] 문의`)
  location.href = `mailto:${to}?subject=${subject}`
}
const set = (r, on) => (r.value = on)

/* ───── 회원 탈퇴 (닉네임을 그대로 입력해야 버튼이 켜짐) ───── */
const leaving = ref(false)
const leaveNick = ref('')
const leaveErr = ref('')
const leaveBusy = ref(false)
const leaveInput = ref(null)
const canLeave = computed(() => leaveNick.value.trim() === auth.user?.nickname && !leaveBusy.value)
function openLeave() {
  leaveNick.value = ''
  leaveErr.value = ''
  leaving.value = true
  nextTick(() => leaveInput.value?.focus())
}
async function leave() {
  if (!canLeave.value) return
  leaveBusy.value = true
  leaveErr.value = ''
  try {
    await auth.deleteAccount()
    leaving.value = false
    notice.value = '탈퇴했어요. 그동안 고마웠어요!'
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => (notice.value = ''), 2500)
  } catch (e) {
    leaveErr.value = e?.message || '탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    leaveBusy.value = false
  }
}

/* ───── 공유 ───── */
const SHARES = [
  { id: 'copy', label: '주소 복사', icon: 'link' },
  { id: 'telegram', label: '텔레그램', icon: 'plane' },
  { id: 'email', label: '이메일', icon: 'mail' },
  { id: 'kakao', label: '카카오톡', icon: 'chat' },
  { id: 'line', label: '라인', icon: 'chatDots' },
  { id: 'discord', label: '디스코드', icon: 'pad' },
]
const notice = ref('')
let noticeTimer = 0
async function share(id) {
  const msg = await shareTo(id)
  if (!msg) return
  notice.value = msg
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = ''), 2500)
}
onBeforeUnmount(() => clearTimeout(noticeTimer))
</script>

<template>
  <div class="screen">
    <header class="screen-head"><h1 class="brand">설정</h1></header>

    <h2 id="theme-label" class="section-label">테마</h2>
    <div class="opts" role="radiogroup" aria-labelledby="theme-label">
      <button
        v-for="t in THEMES"
        :key="t.id"
        class="opt"
        :class="{ on: theme.resolved === t.id }"
        role="radio"
        :aria-checked="theme.resolved === t.id"
        @click="theme.setChoice(t.id)"
      >
        <span class="pv" :style="{ background: t.preview.bg, borderColor: t.preview.border }">
          <i v-for="c in t.preview.colors" :key="c" :style="{ background: c }"></i>
        </span>
        <span class="nm">{{ t.label }}</span>
      </button>
    </div>
    <label class="row standalone">
      <span>시스템 설정 따라가기</span>
      <input type="checkbox" class="switch" :checked="theme.followSystem" :disabled="theme.choice === 'candy'" @change="theme.setFollowSystem($event.target.checked)" />
    </label>

    <h2 class="section-label">게임</h2>
    <div class="panel group">
      <label class="row">
        <span>효과음</span>
        <input type="checkbox" class="switch" :checked="soundOn" @change="set(soundOn, $event.target.checked)" />
      </label>
      <label class="row">
        <span>진동</span>
        <input type="checkbox" class="switch" :checked="vibrateOn" @change="set(vibrateOn, $event.target.checked)" />
      </label>
      <label class="row last">
        <span>앱 전환 시 자동 일시정지</span>
        <input type="checkbox" class="switch" :checked="autoPauseOn" @change="set(autoPauseOn, $event.target.checked)" />
      </label>
    </div>

    <h2 class="section-label">계정</h2>
    <div class="panel group">
      <template v-if="auth.isLoggedIn">
        <div class="row"><span>닉네임</span><span class="muted val">{{ auth.user.nickname }}</span></div>
        <div class="row"><button type="button" class="link" @click="auth.signOut()">로그아웃</button></div>
        <div class="row last"><button type="button" class="link danger" @click="openLeave">회원 탈퇴</button></div>
      </template>
      <div v-else class="row last">
        <span>로그인</span>
        <button type="button" class="btn btn-primary btn-sm" @click="auth.openLogin()">로그인</button>
      </div>
    </div>

    <h2 class="section-label">정보</h2>
    <div class="panel group">
      <router-link to="/terms" class="row nav"><span>이용약관</span><Icon name="right" /></router-link>
      <router-link to="/privacy" class="row nav last"><span>개인정보처리방침</span><Icon name="right" /></router-link>
    </div>

    <h2 class="section-label">공유하기</h2>
    <div class="shares">
      <button v-for="s in SHARES" :key="s.id" type="button" class="share" @click="share(s.id)">
        <span class="ico"><Icon :name="s.icon" /></span>
        <span class="lbl">{{ s.label }}</span>
      </button>
    </div>

    <div class="about">
      <img :src="logo" alt="" width="56" height="56" class="logo" />
      <span class="name">겜돌이 월드</span>
      <span class="en muted">Gamdori World · <span class="num">{{ version }}</span></span>
      <span v-if="auth.isLocalMode" class="muted small">오프라인 모드 · 기록은 이 브라우저에만 저장돼요</span>
      <button type="button" class="btn btn-sm contact" @click="contactDev"><Icon name="mail" /> 개발자에게 연락하기</button>
    </div>

    <p v-if="notice" class="notice" role="status">{{ notice }}</p>

    <Teleport to="body">
      <div v-if="leaving" class="backdrop" @click.self="leaving = false" @keydown.esc="leaving = false">
        <form class="modal" role="dialog" aria-modal="true" aria-labelledby="leave-title" @submit.prevent="leave">
          <h2 id="leave-title">정말 탈퇴할까요?</h2>
          <div class="warn">
            탈퇴하면 바로 지워지고 되돌릴 수 없어요.
            <ul>
              <li>계정(이메일·비밀번호)</li>
              <li>닉네임 — 다른 사람이 쓸 수 있게 돼요</li>
              <li>모든 게임의 랭킹 기록</li>
            </ul>
          </div>
          <p class="muted small left">이 기기에 저장된 개인 기록·Gam 지갑은 그대로 남아요</p>
          <label class="field">
            <span>확인을 위해 닉네임 <b>{{ auth.user?.nickname }}</b> 입력</span>
            <input ref="leaveInput" v-model="leaveNick" maxlength="12" autocomplete="off" />
          </label>
          <p v-if="leaveErr" class="err" role="alert">{{ leaveErr }}</p>
          <button class="btn red" :disabled="!canLeave">{{ leaveBusy ? '탈퇴 중…' : '탈퇴하기' }}</button>
          <button type="button" class="btn" @click="leaving = false">취소</button>
        </form>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.opts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.opt {
  display: flex; flex-direction: column; gap: 8px; padding: 8px; text-align: left;
  border-radius: var(--r-md); border: var(--bw) solid var(--opt-bc); background: var(--surface); box-shadow: var(--sh-sm);
}
.opt.on { outline: 3px solid var(--accent); outline-offset: 2px; }
.pv { height: 60px; display: flex; align-items: flex-end; gap: 4px; padding: 8px; border-radius: 10px; border: 1px solid; }
.pv i { flex: 1; height: 18px; border-radius: 5px; }
.nm { font-size: 13px; font-weight: 700; }
.group { padding: 0 16px; }
.row {
  min-height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  border-bottom: 1px solid var(--line-soft); font-size: 15px;
}
label.row { cursor: pointer; }
.row.last { border-bottom: 0; }
.row.standalone { border: 0; min-height: 44px; font-size: 14px; }
.val { max-width: 60%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.switch:disabled { opacity: 0.4; cursor: not-allowed; }
.link { border: 0; background: none; padding: 0; font-size: 15px; font-weight: 700; }
.danger { color: var(--danger); }
.shares { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.share {
  display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 4px;
  border-radius: var(--r-md); border: var(--bw) solid var(--opt-bc); background: var(--surface); color: var(--text); box-shadow: var(--sh-sm);
}
.share:active { transform: scale(0.97); }
.share .ico {
  width: 44px; height: 44px; display: grid; place-items: center; border-radius: 999px;
  background: var(--surface-2); border: var(--bw) solid var(--bc);
}
.share .lbl { font-size: 13px; font-weight: 700; }
.notice {
  position: fixed; left: 50%; bottom: calc(96px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 30;
  width: max-content; max-width: min(360px, calc(100vw - 32px)); margin: 0; padding: 10px 16px; border-radius: 999px;
  background: var(--text); color: var(--bg); font-size: 13px; font-weight: 700; text-align: center;
}
.about { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 16px 0 8px; text-align: center; }
.logo { width: 56px; height: 56px; border-radius: 50%; border: var(--bw) solid var(--bc); margin-bottom: 6px; }
.name { font-family: var(--font-display); font-weight: var(--display-weight); font-size: 16px; }
.en { font-family: var(--font-num); font-size: 12px; }
.small { font-size: 12px; margin-top: 6px; }
.contact { display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; }
.contact :deep(svg) { width: 18px; height: 18px; }
.nav { color: var(--text); text-decoration: none; }
.nav :deep(svg) { width: 18px; height: 18px; color: var(--muted); }
.backdrop { position: fixed; inset: 0; z-index: 50; background: var(--scrim); display: grid; place-items: center; padding: 20px; }
.modal {
  width: min(380px, 100%); padding: 22px; display: grid; gap: 12px;
  background: var(--surface); color: var(--text); border-radius: var(--r-lg); border: var(--bw) solid var(--bc); box-shadow: var(--sh);
}
.modal h2 { margin: 0; text-align: center; font-family: var(--font-display); font-weight: var(--display-weight); font-size: 20px; }
.warn {
  padding: 12px; border-radius: 12px; font-size: 14px;
  background: color-mix(in srgb, var(--danger) 10%, var(--surface)); border: 1px solid color-mix(in srgb, var(--danger) 40%, var(--surface));
}
.warn ul { margin: 6px 0 0; padding-left: 18px; }
.left { margin: 0; text-align: left; }
.field { display: grid; gap: 4px; font-size: 12px; font-weight: 700; color: var(--muted); }
.field b { color: var(--text); }
.field input {
  width: 100%; height: 48px; padding: 0 14px; border-radius: var(--r-btn2); border: var(--bw) solid var(--bc);
  background: var(--bg); color: var(--text); font-size: 16px;
}
.err { margin: 0; color: var(--danger); font-size: 14px; }
.modal .btn { height: 50px; }
.red { background: var(--danger); border-color: var(--danger); color: #fff; }
.red:disabled { opacity: 0.4; cursor: not-allowed; }
</style>
