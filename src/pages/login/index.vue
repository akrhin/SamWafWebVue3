<template>
  <div class="login-wrapper">
    <div class="login-lang">
      <t-dropdown :options="langOptions" trigger="click" @click="onLangChange">
        <t-button variant="text" :aria-label="t('common.language')">
          <template #icon><translate-icon /></template>
          {{ currentLangLabel }}
        </t-button>
      </t-dropdown>
    </div>
    <div class="login-container">
      <h1 class="login-title">{{ adminTitles.admin_title || t('login.login_sub_title') }}</h1>
      <!-- 登录失败的原因就摆在表单上方（视线必经之路），不再飘到右上角去。
           同一时刻只留一条，新的覆盖旧的 -->
      <t-alert v-if="loginError" theme="error" :message="loginError" class="login-error-tip" close @close="loginError = ''" />
      <t-form
        :data="formData"
        :rules="rules"
        label-width="0"
        @submit="onSubmit"
      >
        <t-form-item name="account">
          <t-input v-model="formData.account" size="large" clearable :placeholder="t('login.input_account_placeholder')">
            <template #prefix-icon><user-icon /></template>
          </t-input>
        </t-form-item>
        <t-form-item name="password">
          <t-input
            v-model="formData.password"
            size="large"
            :type="showPsw ? 'text' : 'password'"
            clearable
            :placeholder="t('login.input_password_placeholder')"
          >
            <template #prefix-icon><lock-on-icon /></template>
            <template #suffix-icon>
              <browse-icon v-if="showPsw" style="cursor: pointer" @click="showPsw = !showPsw" />
              <browse-off-icon v-else style="cursor: pointer" @click="showPsw = !showPsw" />
            </template>
          </t-input>
        </t-form-item>
        <!-- 安全码：仅在后端返回需要安全码（code=-2）时显示 -->
        <t-form-item v-if="showSecretCode" name="secretCode">
          <t-input
            v-model="formData.secretCode"
            size="large"
            type="password"
            autocomplete="one-time-code"
            clearable
            :placeholder="t('login.input_secret_code_placeholder')"
          >
            <template #prefix-icon><secured-icon /></template>
          </t-input>
        </t-form-item>
        <t-form-item>
          <t-button block size="large" type="submit" :loading="loading">
            {{ t('login.login_btn_title') }}
          </t-button>
        </t-form-item>
      </t-form>
    </div>

    <!-- 首次登录/口令到期 强制改密弹窗 -->
    <change-password-dialog
      v-model:visible="showChangePwd"
      :forced="true"
      :reason="changePwdReason"
      :preset-old-password="formData.password"
      @success="onChangePwdSuccess"
    />

    <footer class="copyright">
      Copyright @ 2022-{{ new Date().getFullYear() }} SamWaf. All Rights Reserved
      <t-link theme="primary" @click="handleJumpOnlineUrl">{{ t('login.login_has_question') }}</t-link>
      <a href="https://doc.samwaf.com" target="_blank" rel="noopener noreferrer">{{ t('login.login_online_document') }}</a>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { MessagePlugin, type FormProps } from 'tdesign-vue-next';
import { TranslateIcon, UserIcon, LockOnIcon, SecuredIcon, BrowseIcon, BrowseOffIcon } from 'tdesign-icons-vue-next';
import { useUserStore } from '@/store/modules/user';
import { CODE } from '@/utils/request';
import { getSafeRedirectUrl } from '@/constants';
import { getOnlineUrl } from '@/utils/usuallytool';
import { takeLogoutReason } from '@/utils/localnotice';
import { adminTitles } from '@/utils/adminTitles';
import ChangePasswordDialog from '@/pages/waf/account/components/ChangePasswordDialog.vue';

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

const langOptions = computed(() => [
  { content: t('fe.language.zh'), value: 'zh_CN' },
  { content: t('fe.language.en'), value: 'en_US' },
  { content: t('fe.language.ru'), value: 'ru_RU' },
]);
const currentLang = computed(() => String(locale.value || localStorage.getItem('lang') || 'zh_CN'));
const currentLangLabel = computed(
  () => langOptions.value.find((item) => item.value === currentLang.value)?.content || t('fe.language.zh'),
);

function onLangChange(data: { value?: string | number }) {
  const lang = String(data.value);
  locale.value = lang;
  localStorage.setItem('lang', lang);
  window.location.reload();
}

const loading = ref(false);
const showPsw = ref(false);
const showSecretCode = ref(false);
const showChangePwd = ref(false);
const changePwdReason = ref('');
const loginError = ref('');

// 被踢回登录页时告诉用户一次「为什么」——右上角那一串回声已被抑制，
// 但「登录状态已失效」这条本身是有信息量的，摆在表单上方说一次
if (takeLogoutReason() === 'auth') {
  loginError.value = t('login.session_expired');
}

const formData = reactive({
  account: '',
  password: '',
  secretCode: '',
});

const rules: FormProps['rules'] = {
  account: [{ required: true, message: t('login.rule.account'), type: 'error' }],
  password: [{ required: true, message: t('login.rule.password'), type: 'error' }],
};

const onSubmit: FormProps['onSubmit'] = async ({ validateResult }) => {
  if (validateResult !== true) return;
  loading.value = true;
  loginError.value = '';
  try {
    const res = await userStore.login({
      login_account: formData.account,
      login_password: formData.password,
      login_otp_secret_code: formData.secretCode,
    });
    if (res.code === CODE.REQUEST_SUCCESS) {
      // 首次登录/口令到期：强制改密，改密成功后再进入系统
      if (res.data?.need_change_password) {
        changePwdReason.value = res.data.change_password_reason || '';
        showChangePwd.value = true;
        return;
      }
      MessagePlugin.success(t('login.login_success'));
      const redirect = (route.query.redirect as string) || getSafeRedirectUrl();
      router.replace(redirect);
    } else if (res.code === CODE.NEED_OTP_CODE) {
      // 该账号开启了 2FA，显示安全码输入框让用户补填
      showSecretCode.value = true;
      formData.secretCode = '';
      loginError.value = res.msg;
    } else {
      loginError.value = res.msg || 'Login failed';
    }
  } catch (e: any) {
    // 连不上后端 / 超时：登录页没有铃铛可收，直接摆在表单上方
    loginError.value = t('login.login_request_failed');
  } finally {
    loading.value = false;
  }
};

// 强制改密成功后进入系统
function onChangePwdSuccess() {
  MessagePlugin.success(t('login.login_success'));
  const redirect = (route.query.redirect as string) || getSafeRedirectUrl();
  router.replace(redirect);
}

function handleJumpOnlineUrl() {
  window.open(getOnlineUrl(), '_blank', 'noopener,noreferrer');
}
</script>

<style scoped>
.login-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  background: var(--td-bg-color-page);
}

.login-lang {
  position: absolute;
  top: 16px;
  right: 16px;
}

.login-container {
  width: 400px;
  max-width: calc(100vw - 32px);
  padding: 40px 32px;
  border-radius: var(--td-radius-large);
  background: var(--td-bg-color-container);
  box-shadow: var(--td-shadow-1);
}

@media (max-width: 480px) {
  .login-container {
    padding: 32px 20px;
  }
}

.login-title {
  margin: 0 0 32px;
  font-size: 24px;
  text-align: center;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.copyright {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 24px;
  padding: 0 16px;
  text-align: center;
  color: var(--td-text-color-placeholder);
  font-size: 12px;
}

.copyright a,
.copyright .t-link {
  margin-left: 8px;
  margin-right: 0;
  font-size: 12px;
}

.login-error-tip {
  margin-bottom: 16px;
}
</style>
