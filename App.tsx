import ChainsScreen from './src/screens/ChainsScreen';
import AppIcon, { AppIconName } from './src/components/AppIcon';
import { PREVIEW_MODE } from './src/config/preview';
// App.tsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Image,
  Text,
  StatusBar,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  DeviceEventEmitter,
  ScrollView,
  Linking,
  Platform,
} from 'react-native';
import './src/i18n';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { usePurchaseLifecycle } from './src/services/purchases';
import { useFocusNetwork } from './src/store/useFocusNetwork';
import AsyncStorage from '@react-native-async-storage/async-storage';

import FeedScreen from './src/screens/FeedScreen';
import UploadScreen from './src/screens/UploadScreen';
import TasksScreen from './src/screens/TasksScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import { useAuth } from './src/store/useAuth';

import { useTranslation } from 'react-i18next';

import { useOnboarding } from './src/store/useOnboarding';
import OnboardingScreen from './src/screens/OnboardingScreen';

import InstagramLogsScreen from './src/screens/InstagramLogsScreen';
import FocusNetworkScreen from './src/screens/FocusNetworkScreen';
import MessagesScreen from './src/screens/MessagesScreen';
import AgeGateScreen from './src/screens/AgeGateScreen';
import {
  consumePendingPushOpen,
  installPushOpenHandlers,
  registerPushDevice,
} from './src/services/pushNotifications';
import { getDmUnreadCount } from './src/services/dm';
import { parseViralDeepLink } from './src/services/deepLinks';
import { useChainInvite } from './src/services/chainInvites';

// ✅ EK: API health-check + forgot/reset password için
import {
  API_BASE_URL,
  getAppVersion,
  getUserMessage,
  postForgotPassword,
  postResetPassword,
} from './src/config/api';

type Screen =
  | 'Chains'
  | 'Feed'
  | 'Upload'
  | 'Tasks'
  | 'Profile'
  | 'InstagramLogs'
  | 'FocusNetwork'
  | 'Messages';

/* ----------------- Giriş / Kayıt Ekranı ----------------- */

type AuthMode = 'register' | 'login' | 'forgotStep1' | 'forgotStep2';
type ResetChannel = 'email' | 'phone';

// ✅ lastError içinden email-taken / phone-taken gibi hataları daha okunur hale getir
function parseAuthBackendError(err: string | null | undefined) {
  if (!err) return null;

  const raw = String(err);

  const m = raw.match(/\{[\s\S]*\}$/);
  if (m?.[0]) {
    try {
      const j = JSON.parse(m[0]);
      if (j?.error === 'email-taken') {
        return j?.message || 'Bu e-posta başka bir hesapta kayıtlı.';
      }
      if (j?.error === 'phone-taken') {
        return j?.message || 'Bu telefon başka bir hesapta kayıtlı.';
      }
      if (typeof j?.message === 'string' && j.message.trim().length) return j.message;
    } catch {}
  }

  if (raw.includes('email-taken')) return 'Bu e-posta başka bir hesapta kayıtlı.';
  if (raw.includes('phone-taken')) return 'Bu telefon başka bir hesapta kayıtlı.';
  return raw;
}

// ✅ EK: App.tsx’in “logout sadece butonla” kuralı için callback
type AuthScreenProps = {
  onAuthed?: () => void; // login/register başarılı olunca çağrılır
};

function AuthScreen({ onAuthed }: AuthScreenProps) {
  const { t } = useTranslation();

  const {
    profile,
    saveProfile,
    loginWithCredentials,

    switchUser,
    uiError,
    uiErrorField,
    clearUiError,
    prefillRegister,

    sessionActive,
    isSyncing,
    lastError,

    signOut: _signOut,
    logout: _logout,
    reset: _reset,
  } = useAuth() as any;

  const signOut =
    _signOut ??
    _logout ??
    _reset ??
    (() => {
      console.warn('[AuthScreen] signOut/logout fonksiyonu bulunamadı.');
    });

  const [mode, setMode] = useState<AuthMode>('register');
  const [registerPending, setRegisterPending] = useState(false);
  const [forgotPending, setForgotPending] = useState(false);
  const [resetPending, setResetPending] = useState(false);

  // ✅ Login formu: identifier + password
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Kayıt formu
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');

  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegPasswordConfirm, setShowRegPasswordConfirm] = useState(false);

  // Şifremi unuttum
  const [resetChannel, setResetChannel] = useState<ResetChannel>('email');
  const [resetValue, setResetValue] = useState('');
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetNewPasswordConfirm, setResetNewPasswordConfirm] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [showResetNewPasswordConfirm, setShowResetNewPasswordConfirm] = useState(false);

  // ✅ Profil bilgilerini kayıt formuna doldur (prefillRegister=true iken)
  useEffect(() => {
    if (!profile) return;
    if (!prefillRegister) return;
    setRegFullName(profile.fullName || '');
    setRegEmail(profile.email || '');
    setRegPhone(profile.phone || '');
  }, [profile, prefillRegister]);

  // ✅ Kullanıcı değiştir (prefillRegister=false) modunda otomatik mod değiştirme yapma
  useEffect(() => {
    if (!prefillRegister) return;
    setMode('register');
  }, [prefillRegister]);

  const resetAllAuthInputs = () => {
    setRegFullName('');
    setRegEmail('');
    setRegPhone('');
    setRegPassword('');
    setRegPasswordConfirm('');
    setLoginIdentifier('');
    setLoginPassword('');
    setResetValue('');
    setResetCodeInput('');
    setResetNewPassword('');
    setResetNewPasswordConfirm('');
    setShowRegPassword(false);
    setShowRegPasswordConfirm(false);
    setShowLoginPassword(false);
    setShowResetNewPassword(false);
    setShowResetNewPasswordConfirm(false);
  };

  const handleRegister = async () => {
    if (registerPending || isSyncing) return;

    if (!regFullName.trim() || !regEmail.trim()) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.register.requiredFields', 'Ad ve e-posta zorunludur.'),
      );
      return;
    }
    if (!regPassword || !regPasswordConfirm) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.register.passwordRequired', 'Şifre ve şifre tekrarı zorunludur.'),
      );
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.register.passwordMismatch', 'Şifre ve şifre tekrarı aynı olmalı.'),
      );
      return;
    }

    try {
      if (typeof clearUiError === 'function') clearUiError();
      setRegisterPending(true);

      const result = await saveProfile({
        fullName: regFullName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
      });

      if (!result?.ok) {
        const readable =
          parseAuthBackendError(result?.error) ||
          t('auth.register.failed', 'Kayıt oluşturulamadı.');
        Alert.alert(t('common.error', 'Hata'), readable);
        return;
      }

      Alert.alert(
        t('auth.register.welcomeTitle', 'Hoş geldin'),
        t('auth.register.welcomeBody', 'Hesabın oluşturuldu.'),
      );

      if (typeof onAuthed === 'function') onAuthed();
    } catch (e) {
      console.warn('[AuthScreen] handleRegister error:', e);
      Alert.alert(
        t('common.error', 'Hata'),
        t('auth.register.failedTryAgain', 'Kayıt oluşturulamadı. Lütfen tekrar dene.'),
      );
    } finally {
      setRegisterPending(false);
    }
  };

  const handleLogin = async () => {
    if (!loginIdentifier.trim()) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.login.identifierRequired', 'E-posta veya telefon yazmalısın.'),
      );
      return;
    }
    if (!loginPassword) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.login.passwordRequired', 'Şifreni yazmalısın.'),
      );
      return;
    }

    if (typeof clearUiError === 'function') clearUiError();

    const result = await loginWithCredentials({
      identifier: loginIdentifier.trim(),
      password: loginPassword,
    });

    if (!result.ok) {
      Alert.alert(
        t('common.error', 'Hata'),
        result.error || t('auth.login.failed', 'Giriş yapılamadı.'),
      );
      return;
    }

    setLoginPassword('');
    if (typeof onAuthed === 'function') onAuthed();
  };

  const handleStartForgot = () => {
    setResetValue('');
    setResetCodeInput('');
    setResetNewPassword('');
    setResetNewPasswordConfirm('');
    setResetChannel('email');
    setMode('forgotStep1');
  };

  const handleSendResetCode = async () => {
    if (forgotPending) return;

    if (!resetValue.trim()) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        resetChannel === 'email'
          ? t('auth.forgot.emailRequired', 'Lütfen kayıtlı e-posta adresini gir.')
          : t('auth.forgot.phoneRequired', 'Lütfen kayıtlı telefon numaranı gir.'),
      );
      return;
    }

    try {
      if (typeof clearUiError === 'function') clearUiError();
      setForgotPending(true);

      const result = await postForgotPassword({
        identifier: resetValue.trim(),
      });

      Alert.alert(
        t('auth.forgot.codeSentTitle', 'Kod gönderildi'),
        result?.message || t('auth.forgot.codeSentBody', 'Doğrulama kodu gönderildi.'),
      );

      // ✅ Telefon tarafı backend’de henüz tam aktif değil; step2’ye sadece email için geç
      if (resetChannel === 'email') {
        setMode('forgotStep2');
      }
    } catch (e) {
      console.warn('[AuthScreen] handleSendResetCode error:', e);
      Alert.alert(
        t('common.error', 'Hata'),
        getUserMessage(e, t('auth.forgot.codeFailed', 'Kod gönderilemedi.')),
      );
    } finally {
      setForgotPending(false);
    }
  };

  const handleResetPassword = async () => {
    if (resetPending) return;

    const cleanCode = resetCodeInput.replace(/\D+/g, '').slice(0, 6);

    if (!cleanCode) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.forgot.codeRequired', 'Doğrulama kodunu gir.'),
      );
      return;
    }

    if (cleanCode.length !== 6) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.forgot.codeMustBe6', 'Doğrulama kodu 6 haneli olmalı.'),
      );
      return;
    }

    if (!resetNewPassword || !resetNewPasswordConfirm) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.forgot.newPasswordRequired', 'Yeni şifre ve tekrarını yazmalısın.'),
      );
      return;
    }

    if (resetNewPassword !== resetNewPasswordConfirm) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.forgot.newPasswordMismatch', 'Yeni şifreler aynı olmalı.'),
      );
      return;
    }

    if (resetNewPassword.length < 8) {
      Alert.alert(
        t('common.warning', 'Uyarı'),
        t('auth.forgot.passwordMin8', 'Yeni şifre en az 8 karakter olmalı.'),
      );
      return;
    }

    try {
      if (typeof clearUiError === 'function') clearUiError();
      setResetPending(true);

      const result = await postResetPassword({
        identifier: resetValue.trim(),
        code: cleanCode,
        newPassword: resetNewPassword,
      });

      Alert.alert(
        t('common.success', 'Başarılı'),
        result?.message ||
          t(
            'auth.forgot.updatedBody',
            'Şifren güncellendi. Şimdi yeni şifrenle giriş yapabilirsin.',
          ),
      );

      setResetCodeInput('');
      setResetNewPassword('');
      setResetNewPasswordConfirm('');
      setMode('login');
    } catch (e) {
      console.warn('[AuthScreen] handleResetPassword error:', e);
      Alert.alert(
        t('common.error', 'Hata'),
        getUserMessage(e, t('auth.forgot.updateFailed', 'Şifre sıfırlanamadı.')),
      );
    } finally {
      setResetPending(false);
    }
  };

  const handleSwitchUserUi = () => {
    Alert.alert(
      t('auth.switch.title', 'Kullanıcı değiştir'),
      t('auth.switch.body', 'Alanlar temizlenecek. Giriş için e-posta/telefon + şifre gerekir.'),
      [
        { text: t('common.cancel', 'Vazgeç'), style: 'cancel' },
        {
          text: t('common.continue', 'Devam'),
          style: 'destructive',
          onPress: () => {
            if (typeof switchUser === 'function') {
              switchUser();
            } else if (typeof signOut === 'function') {
              signOut();
            }

            resetAllAuthInputs();
            setMode('login');
          },
        },
      ],
    );
  };

  const inlineError = useMemo(() => {
    if (uiError && String(uiError).trim().length) return String(uiError);
    if (lastError && String(lastError).trim().length) return String(lastError);
    return null;
  }, [uiError, lastError]);

  const borderFor = (field: any) => (uiErrorField === field ? '#b00020' : '#ddd');

  // -------- REGISTER --------
  if (mode === 'register') {
    return (
      <View style={styles.authRoot}>
        <Text style={styles.authTitle}>{t('auth.welcome.title', 'Hoş geldin 👋')}</Text>
        <Text style={styles.authSubtitle}>
          {t('auth.register.subtitle', 'Gerçek kullanıcılar için kayıt formu.')}
        </Text>

        <Text style={styles.authLabel}>{t('auth.register.fullNameLabel', 'Ad Soyad')}</Text>
        <TextInput
          cursorColor="#111"
          placeholder={t('auth.register.fullNamePlaceholder', 'Ad Soyad')}
          placeholderTextColor="#999"
          value={regFullName}
          onChangeText={setRegFullName}
          style={[styles.authInput, { borderColor: '#ddd' }]}
        />

        <Text style={styles.authLabel}>{t('auth.register.emailLabel', 'E-posta')}</Text>
        <TextInput
          cursorColor="#111"
          placeholder={t('auth.register.emailPlaceholder', 'ornek@mail.com')}
          placeholderTextColor="#999"
          value={regEmail}
          onChangeText={setRegEmail}
          style={[styles.authInput, { borderColor: borderFor('email') }]}
          keyboardType="email-address"
          autoCapitalize="none"
        />

        <Text style={styles.authLabel}>{t('auth.register.phoneLabel', 'Telefon (opsiyonel)')}</Text>
        <View style={styles.authPhoneRow}>
          <View style={styles.authCountryBox}>
            <Text style={styles.authCountryCodeText}>+90</Text>
          </View>
          <TextInput
          cursorColor="#111"
            placeholder={t('auth.register.phonePlaceholder', '5xx xxx xx xx')}
            placeholderTextColor="#999"
            value={regPhone}
            onChangeText={setRegPhone}
            style={[
              styles.authInput,
              styles.authPhoneInput,
              { borderColor: borderFor('phone') },
            ]}
            keyboardType="phone-pad"
          />
        </View>

        <Text style={styles.authLabel}>{t('auth.register.passwordLabel', 'Şifre')}</Text>
        <View style={styles.authPasswordRow}>
          <TextInput
          cursorColor="#111"
            placeholder={t('auth.register.passwordPlaceholder', 'Şifren')}
            placeholderTextColor="#999"
            value={regPassword}
            onChangeText={setRegPassword}
            style={[
              styles.authInput,
              styles.authPasswordInput,
              { borderColor: borderFor('password') },
            ]}
            secureTextEntry={!showRegPassword}
          />
          <TouchableOpacity
            style={styles.authShowPasswordBtn}
            onPress={() => setShowRegPassword(prev => !prev)}
          >
            <Text style={styles.authShowPasswordText}>
              {showRegPassword ? t('common.hide', 'Gizle') : t('common.show', 'Göster')}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.authLabel}>
          {t('auth.register.passwordConfirmLabel', 'Şifre (tekrar)')}
        </Text>
        <View style={styles.authPasswordRow}>
          <TextInput
          cursorColor="#111"
            placeholder={t('auth.register.passwordConfirmPlaceholder', 'Şifre tekrar')}
            placeholderTextColor="#999"
            value={regPasswordConfirm}
            onChangeText={setRegPasswordConfirm}
            style={[styles.authInput, styles.authPasswordInput]}
            secureTextEntry={!showRegPasswordConfirm}
          />
          <TouchableOpacity
            style={styles.authShowPasswordBtn}
            onPress={() => setShowRegPasswordConfirm(prev => !prev)}
          >
            <Text style={styles.authShowPasswordText}>
              {showRegPasswordConfirm ? t('common.hide', 'Gizle') : t('common.show', 'Göster')}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.authPasswordHint}>
          {t(
            'auth.register.passwordHint',
            'Şifre en az 8 karakter olmalı; büyük/küçük harf, rakam ve işaret içermeli.',
          )}
        </Text>

        {!!inlineError ? (
          <Text style={{ color: '#b00020', marginTop: 8, marginBottom: 2, fontSize: 13 }}>
            {inlineError}
          </Text>
        ) : null}

        <TouchableOpacity
          style={styles.authButton}
          onPress={handleRegister}
          disabled={registerPending || isSyncing}
        >
          <Text style={styles.authButtonText}>
            {registerPending || isSyncing
              ? t('common.saving', 'Kaydediliyor...')
              : t('auth.register.submit', 'Kayıt Ol')}
          </Text>
        </TouchableOpacity>

        {registerPending || isSyncing ? (
          <View style={{ marginTop: 10, alignItems: 'center' }}>
            <ActivityIndicator />
          </View>
        ) : null}

        <TouchableOpacity style={styles.authLinkBtn} onPress={() => setMode('login')}>
          <Text style={styles.authLinkText}>
            {t('auth.login.haveAccount', 'Zaten hesabın var mı? Giriş Yap')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.authLinkBtn, { marginTop: 6 }]}
          onPress={handleSwitchUserUi}
        >
          <Text style={styles.authLinkText}>
            {t('auth.login.switchUser', 'Kullanıcı Değiştir')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // -------- FORGOT STEP 1 --------
  if (mode === 'forgotStep1') {
    return (
      <View style={styles.authRoot}>
        <Text style={styles.authTitle}>{t('auth.forgot.title', 'Şifremi Unuttum')}</Text>
        <Text style={styles.authSubtitle}>
          {t(
            'auth.forgot.subtitle',
            'Kayıtlı e-posta adresin veya telefon numaran ile doğrulama kodu alabilirsin.',
          )}
        </Text>

        <View style={styles.resetChannelRow}>
          <TouchableOpacity
            style={[
              styles.resetChannelChip,
              resetChannel === 'email' && styles.resetChannelChipActive,
            ]}
            onPress={() => setResetChannel('email')}
          >
            <Text
              style={[
                styles.resetChannelText,
                resetChannel === 'email' && styles.resetChannelTextActive,
              ]}
            >
              {t('auth.forgot.channelEmail', 'E-posta')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.resetChannelChip,
              resetChannel === 'phone' && styles.resetChannelChipActive,
            ]}
            onPress={() => setResetChannel('phone')}
          >
            <Text
              style={[
                styles.resetChannelText,
                resetChannel === 'phone' && styles.resetChannelTextActive,
              ]}
            >
              {t('auth.forgot.channelPhone', 'Telefon')}
            </Text>
          </TouchableOpacity>
        </View>

        <TextInput
          cursorColor="#111"
          placeholder={
            resetChannel === 'email'
              ? t('auth.forgot.emailPlaceholder', 'Kayıtlı e-posta adresin')
              : t('auth.forgot.phonePlaceholder', 'Kayıtlı telefon numaran')
          }
          placeholderTextColor="#999"
          value={resetValue}
          onChangeText={setResetValue}
          style={styles.authInput}
          keyboardType={resetChannel === 'email' ? 'email-address' : 'phone-pad'}
          autoCapitalize="none"
        />

        <TouchableOpacity
          style={styles.authButton}
          onPress={handleSendResetCode}
          disabled={forgotPending}
        >
          <Text style={styles.authButtonText}>
            {forgotPending
              ? t('common.loading', 'Gönderiliyor...')
              : t('auth.forgot.sendCode', 'Doğrulama Kodu Gönder')}
          </Text>
        </TouchableOpacity>

        {forgotPending ? (
          <View style={{ marginTop: 10, alignItems: 'center' }}>
            <ActivityIndicator />
          </View>
        ) : null}

        <TouchableOpacity style={styles.authLinkBtn} onPress={() => setMode('login')}>
          <Text style={styles.authLinkText}>
            {t('auth.login.backToLogin', '← Giriş ekranına dön')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.authLinkBtn, { marginTop: 6 }]}
          onPress={handleSwitchUserUi}
        >
          <Text style={styles.authLinkText}>
            {t('auth.login.switchUser', 'Kullanıcı Değiştir')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // -------- FORGOT STEP 2 --------
  if (mode === 'forgotStep2') {
    return (
      <View style={styles.authRoot}>
        <Text style={styles.authTitle}>{t('auth.forgot.verifyTitle', 'Kodu Doğrula')}</Text>
        <Text style={styles.authSubtitle}>
          {t('auth.forgot.verifySubtitle', 'Gelen doğrulama kodunu ve yeni şifreni gir.')}
        </Text>

        <TextInput
          cursorColor="#111"
          placeholder={t('auth.forgot.codePlaceholder', 'Doğrulama kodu')}
          placeholderTextColor="#999"
          value={resetCodeInput}
          onChangeText={(v) => setResetCodeInput(v.replace(/\D+/g, '').slice(0, 6))}
          style={styles.authInput}
          keyboardType="number-pad"
          maxLength={6}
        />

        <View style={styles.authPasswordRow}>
          <TextInput
          cursorColor="#111"
            placeholder={t('auth.forgot.newPasswordPlaceholder', 'Yeni şifre')}
            placeholderTextColor="#999"
            value={resetNewPassword}
            onChangeText={setResetNewPassword}
            style={[styles.authInput, styles.authPasswordInput]}
            secureTextEntry={!showResetNewPassword}
          />
          <TouchableOpacity
            style={styles.authShowPasswordBtn}
            onPress={() => setShowResetNewPassword((p) => !p)}
          >
            <Text style={styles.authShowPasswordText}>
              {showResetNewPassword ? t('common.hide', 'Gizle') : t('common.show', 'Göster')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.authPasswordRow}>
          <TextInput
          cursorColor="#111"
            placeholder={t('auth.forgot.newPasswordConfirmPlaceholder', 'Yeni şifre (tekrar)')}
            placeholderTextColor="#999"
            value={resetNewPasswordConfirm}
            onChangeText={setResetNewPasswordConfirm}
            style={[styles.authInput, styles.authPasswordInput]}
            secureTextEntry={!showResetNewPasswordConfirm}
          />
          <TouchableOpacity
            style={styles.authShowPasswordBtn}
            onPress={() => setShowResetNewPasswordConfirm((p) => !p)}
          >
            <Text style={styles.authShowPasswordText}>
              {showResetNewPasswordConfirm ? t('common.hide', 'Gizle') : t('common.show', 'Göster')}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.authButton}
          onPress={handleResetPassword}
          disabled={resetPending}
        >
          <Text style={styles.authButtonText}>
            {resetPending
              ? t('common.loading', 'Güncelleniyor...')
              : t('auth.forgot.updateButton', 'Şifreyi Güncelle')}
          </Text>
        </TouchableOpacity>

        {resetPending ? (
          <View style={{ marginTop: 10, alignItems: 'center' }}>
            <ActivityIndicator />
          </View>
        ) : null}

        <TouchableOpacity style={styles.authLinkBtn} onPress={() => setMode('login')}>
          <Text style={styles.authLinkText}>
            {t('auth.login.backToLogin', '← Giriş ekranına dön')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.authLinkBtn, { marginTop: 6 }]}
          onPress={handleSwitchUserUi}
        >
          <Text style={styles.authLinkText}>
            {t('auth.login.switchUser', 'Kullanıcı Değiştir')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // -------- LOGIN --------
  return (
    <View style={styles.authRoot}>
      <Text style={styles.authTitle}>{t('auth.login.title', 'Giriş Yap')}</Text>
      <Text style={styles.authSubtitle}>
        {t('auth.login.subtitle', 'E-posta/telefon ve şifren ile giriş yap.')}
      </Text>

      <TextInput
          cursorColor="#111"
        placeholder={t('auth.login.identifierPlaceholder', 'E-posta veya Telefon')}
        placeholderTextColor="#999"
        value={loginIdentifier}
        onChangeText={setLoginIdentifier}
        style={[styles.authInput, { borderColor: borderFor('identifier') }]}
        autoCapitalize="none"
      />

      <View style={styles.authPasswordRow}>
        <TextInput
          cursorColor="#111"
          placeholder={t('auth.login.passwordPlaceholder', 'Şifren')}
          placeholderTextColor="#999"
          value={loginPassword}
          onChangeText={setLoginPassword}
          style={[
            styles.authInput,
            styles.authPasswordInput,
            { borderColor: borderFor('password') },
          ]}
          secureTextEntry={!showLoginPassword}
        />
        <TouchableOpacity
          style={styles.authShowPasswordBtn}
          onPress={() => setShowLoginPassword((p) => !p)}
        >
          <Text style={styles.authShowPasswordText}>
            {showLoginPassword ? t('common.hide', 'Gizle') : t('common.show', 'Göster')}
          </Text>
        </TouchableOpacity>
      </View>

      {!!inlineError ? (
        <Text style={{ color: '#b00020', marginTop: 8, marginBottom: 2, fontSize: 13 }}>
          {inlineError}
        </Text>
      ) : null}

      <TouchableOpacity style={styles.authButton} onPress={handleLogin} disabled={isSyncing}>
        <Text style={styles.authButtonText}>
          {isSyncing
            ? t('auth.login.loading', 'Giriş...')
            : t('auth.login.loginButton', 'Giriş Yap')}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.authLinkBtn} onPress={handleStartForgot}>
        <Text style={styles.authLinkText}>
          {t('auth.login.forgotPassword', 'Şifremi Unuttum')}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.authLinkBtn} onPress={() => setMode('register')}>
        <Text style={styles.authLinkText}>
          {t('auth.register.cta', 'Yeni kullanıcı mısın? Kayıt Ol')}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.authLinkBtn, { marginTop: 6 }]}
        onPress={handleSwitchUserUi}
      >
        <Text style={styles.authLinkText}>
          {t('auth.login.switchUser', 'Kullanıcı Değiştir')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}


function TermsScreen({ onAccept }: { onAccept: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.termsRoot}>
      <ScrollView contentContainerStyle={styles.termsScrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.termsTitle}>{t('terms.title')}</Text>
        <Text style={styles.termsSubtitle}>{t('terms.subtitle')}</Text>

        <View style={styles.termsCard}>
          <Text style={styles.termsCardTitle}>{t('terms.rulesTitle')}</Text>
          <Text style={styles.termsBody}>{t('terms.rulesBody')}</Text>
        </View>

        <View style={styles.termsCard}>
          <Text style={styles.termsCardTitle}>{t('terms.reportTitle')}</Text>
          <Text style={styles.termsBody}>{t('terms.reportBody')}</Text>
        </View>

        <View style={styles.termsCard}>
          <Text style={styles.termsCardTitle}>{t('terms.moderationTitle')}</Text>
          <Text style={styles.termsBody}>{t('terms.moderationBody')}</Text>
        </View>

        <View style={styles.termsCard}>
          <Text style={styles.termsCardTitle}>{t('terms.accountTitle')}</Text>
          <Text style={styles.termsBody}>{t('terms.accountBody')}</Text>
        </View>

        <Text style={styles.termsFootnote}>{t('terms.footnote')}</Text>
      </ScrollView>

      <TouchableOpacity style={styles.termsAcceptButton} onPress={onAccept}>
        <Text style={styles.termsAcceptButtonText}>{t('terms.accept')}</Text>
      </TouchableOpacity>
    </View>
  );
}

/* ----------------- Üst Bar ----------------- */

type TopBarProps = {
  current: Screen;
  username: string;
  dmUnreadCount: number;
  onNavigate: (screen: Screen) => void;
  onMessages: () => void;
  onLogout: () => void;
};

function TopBar({ current, dmUnreadCount, onMessages, onLogout }: TopBarProps) {
  const { t } = useTranslation();
  const dark = current === 'Feed';
  const ink = dark ? '#F5F5F7' : '#1C2028';
  return <View style={[styles.brandBar, { backgroundColor: dark ? '#0B0C10' : '#FAFAFA', borderBottomColor: dark ? '#242630' : '#E8E8EC' }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View accessible accessibilityLabel="Viral" style={{ width: 34, height: 34, borderRadius: 17, overflow: 'hidden' }}><Image source={require('./src/assets/viral/logo.png')} style={{ position: 'absolute', width: 74, height: 74, left: -20, top: -8 }} /></View>
      <Text style={[styles.wordmark, { color: ink, fontSize: 24 }]}>Viral</Text>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('nav.messages', 'Mesajlar')} onPress={onMessages} style={styles.iconAction}>
        <AppIcon name="message" color={ink} size={23} />
        {dmUnreadCount > 0 && <View style={styles.navBadge}><Text style={styles.navBadgeText}>{dmUnreadCount > 99 ? '99+' : dmUnreadCount}</Text></View>}
      </TouchableOpacity>
      {current === 'Profile' && <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('nav.logout', 'Çıkış')} style={styles.iconAction} onPress={() => Alert.alert(t('nav.logout', 'Çıkış'), '', [{ text: t('common.cancel', 'Vazgeç'), style: 'cancel' }, { text: t('nav.logout', 'Çıkış'), onPress: onLogout }])}><AppIcon name="more" color={ink} /></TouchableOpacity>}
    </View>
  </View>;
}
function BottomBar({ current, onNavigate }: { current: Screen; onNavigate: (screen: Screen) => void }) {
  const { t } = useTranslation();
  const dark = current === 'Feed';
  const tabs: { screen: Screen; icon: AppIconName; label: string }[] = [
    { screen: 'Feed', icon: 'home', label: t('nav.feed', 'Akış') },
    { screen: 'FocusNetwork', icon: 'users', label: 'Focus' },
    { screen: 'Tasks', icon: 'tasks', label: t('nav.tasks', 'Görevler') },
    { screen: 'Chains', icon: 'repost', label: t('chains.nav') },
    { screen: 'Profile', icon: 'profile', label: t('nav.profile', 'Profil') },
  ];
  return <View style={[styles.bottomNav, { backgroundColor: dark ? '#0B0C10' : '#FAFAFA', borderTopColor: dark ? '#242630' : '#E8E8EC' }]}>
    {tabs.map(tab => { const active = current === tab.screen; const color = active ? '#E50914' : dark ? '#A2A6B4' : '#777D88'; return <TouchableOpacity key={tab.screen} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: active }} onPress={() => onNavigate(tab.screen)} style={styles.bottomNavItem}>
      <AppIcon name={tab.icon} color={color} size={23} /><Text style={[styles.bottomNavLabel, { color }]} maxFontSizeMultiplier={1.2}>{tab.label}</Text>
    </TouchableOpacity>; })}
  </View>;
}

/* ----------------- Ana Uygulama ----------------- */

const AGE_GATE_PASSED_KEY = 'viral.ageGate.passed'; // "1" | ""
const AGE_GATE_BIRTH_KEY = 'viral.ageGate.birthISO'; // "YYYY-MM-DD"
const FORCE_AUTH_KEY = 'viral.forceAuthAfterLogout'; // "1" | ""
const TERMS_ACCEPTED_KEY = 'viral.termsAccepted.v1'; // "1" | ""

// ✅ EK: Akış’a düşecek “paylaşımdan gelen içerik” kuyruğu
const PENDING_SHARE_TO_FEED_KEY = 'viral.pendingShareToFeed';


const CURRENT_APP_VERSION = '1.0.18';
const DEFAULT_ANDROID_STORE_URL = 'https://play.google.com/store/apps/details?id=com.viral_new';
const DEFAULT_IOS_STORE_URL = 'https://apps.apple.com/';

function normalizeVersionParts(version: string): number[] {
  return String(version || '')
    .split('.')
    .map(part => {
      const n = Number(String(part).replace(/[^\d]/g, ''));
      return Number.isFinite(n) ? n : 0;
    });
}

function compareVersions(a: string, b: string): number {
  const aa = normalizeVersionParts(a);
  const bb = normalizeVersionParts(b);
  const len = Math.max(aa.length, bb.length);

  for (let i = 0; i < len; i += 1) {
    const av = aa[i] ?? 0;
    const bv = bb[i] ?? 0;
    if (av > bv) return 1;
    if (av < bv) return -1;
  }

  return 0;
}

// ✅ EK: küçük timeout’lu fetch (release’te “bekliyor” gibi kalmasın)
async function fetchWithTimeout(url: string, opts: any = {}, timeoutMs = 3500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
  }
}

const AppContent: React.FC = () => {
  const { t } = useTranslation();
  usePurchaseLifecycle();
  const [currentScreen, setCurrentScreen] = useState<Screen>('Feed');
  const [pendingPushPostId, setPendingPushPostId] = useState<string | null>(null);
  const [pendingDmUserId, setPendingDmUserId] = useState<number | null>(null);
  const [pendingProfileHandle, setPendingProfileHandle] = useState<string | null>(null);
  const [dmUnreadCount, setDmUnreadCount] = useState(0);

  useEffect(() => {
    const unsubscribe = installPushOpenHandlers();
    return unsubscribe;
  }, []);

  useEffect(() => {
    const openPayload = (payload: any) => {
      const type = payload?.type != null ? String(payload.type).trim().toLowerCase() : '';
      if (type === 'dm') {
        const senderId = Number(payload?.senderUserId ?? 0);
        setPendingDmUserId(Number.isFinite(senderId) && senderId > 0 ? senderId : null);
        setCurrentScreen('Messages');
        return;
      }

      const postId = payload?.postId != null ? String(payload.postId).trim() : '';
      if (!postId) return;
      setPendingPushPostId(postId);
      setCurrentScreen('Feed');
    };

    const sub = DeviceEventEmitter.addListener('viral_push_open', openPayload);
    void consumePendingPushOpen().then(openPayload);

    return () => sub.remove();
  }, []);

  const handleDeepLink = useCallback((url: string | null | undefined) => {
    const target = parseViralDeepLink(url);
    if (!target) return;

    if (target.type === 'chain') {
      useChainInvite.getState().setPending(String(target.chainId) + ':' + target.inviteCode);
      setCurrentScreen('Profile');
      return;
    }
    if (target.type === 'post') {
      setPendingPushPostId(target.postId);
      setCurrentScreen('Feed');
      return;
    }
    if (target.type === 'profile') {
      setPendingProfileHandle(target.handle);
      setCurrentScreen('FocusNetwork');
      return;
    }
    if (target.type === 'messages') {
      setPendingDmUserId(target.userId ?? null);
      setCurrentScreen('Messages');
      return;
    }
    setCurrentScreen('Feed');
  }, []);

  useEffect(() => {
    void Linking.getInitialURL().then(handleDeepLink).catch(() => {});
    const sub = Linking.addEventListener('url', event => handleDeepLink(event.url));
    return () => sub.remove();
  }, [handleDeepLink]);

  const auth = useAuth() as any;
  useEffect(() => {
    // Clear account-specific data here. Focus loads its lists when opened.
    useFocusNetwork.getState().setOwner(auth?.sessionActive ? auth.backendUserId ?? null : null);
  }, [auth?.sessionActive, auth?.backendUserId]);
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('viral_navigate', (screen: string) => { if (screen === 'Profile') setCurrentScreen('Profile'); });
    return () => subscription.remove();
  }, []);

  const [authBooted, setAuthBooted] = useState(false);

  const [forceAuthHydrated, setForceAuthHydrated] = useState(false);
  const [forceAuth, setForceAuth] = useState<boolean>(false);
  const [termsHydrated, setTermsHydrated] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [versionCheckDone, setVersionCheckDone] = useState(false);

  const sessionActive: boolean = auth?.sessionActive === true;

  const profile = auth?.profile ?? null;
  const userId = auth?.userId ?? auth?.id ?? null;

  const refreshDmUnread = useCallback(async () => {
    if (!sessionActive) {
      setDmUnreadCount(0);
      return;
    }
    try {
      const count = await getDmUnreadCount();
      setDmUnreadCount(count);
    } catch {}
  }, [sessionActive]);

  useEffect(() => {
    if (!sessionActive) {
      setDmUnreadCount(0);
      return;
    }

    void refreshDmUnread();
    const timer = setInterval(() => void refreshDmUnread(), 15000);
    const sub = DeviceEventEmitter.addListener('viral_dm_unread_changed', (payload: any) => {
      const count = Number(payload?.count);
      if (Number.isFinite(count) && count >= 0) setDmUnreadCount(count);
      else void refreshDmUnread();
    });

    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [sessionActive, refreshDmUnread]);

  useEffect(() => {
    if (!sessionActive) return;

    const backendUserId = Number(auth?.backendUserId ?? auth?.user?.id ?? userId);
    if (!Number.isFinite(backendUserId) || backendUserId <= 0) return;

    let unsubscribeRefresh: (() => void) | null = null;
    let cancelled = false;

    void registerPushDevice({
      userId: backendUserId,
      deviceId: auth?.deviceId ?? null,
    })
      .then(unsubscribe => {
        if (cancelled) {
          unsubscribe?.();
          return;
        }
        unsubscribeRefresh = unsubscribe;
      })
      .catch(error => console.warn('[App] push registration failed:', error));

    return () => {
      cancelled = true;
      unsubscribeRefresh?.();
    };
  }, [sessionActive, auth?.backendUserId, auth?.user?.id, auth?.deviceId, userId]);

  useEffect(() => {
    if (!sessionActive || currentScreen !== 'Feed' || !pendingPushPostId) return;

    const timer = setTimeout(() => {
      DeviceEventEmitter.emit('viral_feed_open_post', { postId: pendingPushPostId });
      setPendingPushPostId(null);
    }, 250);

    return () => clearTimeout(timer);
  }, [sessionActive, currentScreen, pendingPushPostId]);

  const signOut =
    auth?.signOut ??
    auth?.logout ??
    auth?.reset ??
    (() => {
      console.warn('[App] signOut/logout fonksiyonu bulunamadı.');
    });

  const lastError = auth?.lastError ?? null;

  const {
    hydrated: onboardingHydrated,
    seen: onboardingSeen,
    hydrate: hydrateOnboarding,
    markSeen: markOnboardingSeen,
  } = useOnboarding();

  const [ageHydrated, setAgeHydrated] = useState(false);
  const [agePassed, setAgePassed] = useState<boolean>(false);
  const [ageBlocked, setAgeBlocked] = useState<boolean>(false);

  useEffect(() => {
    (async () => {
      try {
        const state = (useAuth as any).getState ? (useAuth as any).getState() : null;

        if (state) {
          if (typeof state.hydrate === 'function') {
            await state.hydrate();
          } else if (typeof state.init === 'function') {
            await state.init();
          } else {
            console.warn('[App] useAuth.getState().hydrate/init bulunamadı.');
          }
        }
      } catch (e) {
        console.warn('[App] auth hydrate/init çağrısı hata verdi:', e);
      } finally {
        setAuthBooted(true);
      }
    })();

    if (typeof hydrateOnboarding === 'function') {
      hydrateOnboarding();
    }

    (async () => {
      try {
        const passedRaw = await AsyncStorage.getItem(AGE_GATE_PASSED_KEY);
        const passed = passedRaw === '1';
        setAgePassed(passed);
        setAgeBlocked(false);
      } catch (e) {
        console.warn('[App] age gate hydrate error:', e);
        setAgePassed(false);
        setAgeBlocked(false);
      } finally {
        setAgeHydrated(true);
      }
    })();

    (async () => {
      try {
        const raw = await AsyncStorage.getItem(FORCE_AUTH_KEY);
        setForceAuth(raw === '1');
      } catch (e) {
        console.warn('[App] FORCE_AUTH_KEY hydrate error:', e);
        setForceAuth(false);
      } finally {
        setForceAuthHydrated(true);
      }
    })();

    (async () => {
      try {
        const raw = await AsyncStorage.getItem(TERMS_ACCEPTED_KEY);
        setTermsAccepted(raw === '1');
      } catch (e) {
        console.warn('[App] TERMS_ACCEPTED_KEY hydrate error:', e);
        setTermsAccepted(false);
      } finally {
        setTermsHydrated(true);
      }
    })();
  }, [hydrateOnboarding]);

  const handleLogout = async () => {
    try {
      await AsyncStorage.setItem(FORCE_AUTH_KEY, '1');
      setForceAuth(true);
    } catch (e) {
      console.warn('[App] set FORCE_AUTH_KEY error:', e);
    }
    signOut();
    setCurrentScreen('Feed');
  };

  const clearForceAuth = async () => {
    try {
      await AsyncStorage.removeItem(FORCE_AUTH_KEY);
    } catch (e) {
      console.warn('[App] remove FORCE_AUTH_KEY error:', e);
    } finally {
      setForceAuth(false);
    }
  };


  const handleAcceptTerms = async () => {
    try {
      await AsyncStorage.setItem(TERMS_ACCEPTED_KEY, '1');
      setTermsAccepted(true);
    } catch (e) {
      console.warn('[App] set TERMS_ACCEPTED_KEY error:', e);
      Alert.alert(t('common.error'), t('pro.actionFailed'));
    }
  };


  const checkAppVersion = async () => {
    if (PREVIEW_MODE) return;
    try {
      const info = await getAppVersion();
      const latestVersion = String(info?.latestVersion || '').trim();
      const minimumSupportedVersion = String(info?.minimumSupportedVersion || '').trim();
      const mustUpdateByLatest = latestVersion
        ? compareVersions(CURRENT_APP_VERSION, latestVersion) < 0
        : false;
      const mustUpdateByMinimum = minimumSupportedVersion
        ? compareVersions(CURRENT_APP_VERSION, minimumSupportedVersion) < 0
        : false;
      const mustUpdate = mustUpdateByLatest || mustUpdateByMinimum;

      if (!mustUpdate) return;

      const storeUrl = Platform.OS === 'ios'
        ? info?.iosStoreUrl || DEFAULT_IOS_STORE_URL
        : info?.androidStoreUrl || DEFAULT_ANDROID_STORE_URL;

      const openStore = async () => {
        try {
          await Linking.openURL(storeUrl);
        } catch (e) {
          console.warn('[App] store url open error:', e);
          Alert.alert(t('common.error'), t('bridge.openFailed'));
        }
      };

      Alert.alert(
        t('update.title'),
        t('update.body'),
        info?.forceUpdate || mustUpdateByMinimum
          ? [
              {
                text: t('update.action'),
                onPress: () => {
                  void openStore();
                },
              },
            ]
          : [
              { text: 'Daha Sonra', style: 'cancel' },
              {
                text: 'Güncelle',
                onPress: () => {
                  void openStore();
                },
              },
            ],
        { cancelable: !(info?.forceUpdate || mustUpdateByMinimum) },
      );
    } catch (e) {
      console.warn('[App] version check error:', e);
    } finally {
      setVersionCheckDone(true);
    }
  };

  useEffect(() => {
    if (!authBooted || !onboardingHydrated || !ageHydrated || !forceAuthHydrated || !termsHydrated) return;
    if (versionCheckDone) return;
    void checkAppVersion();
  }, [authBooted, onboardingHydrated, ageHydrated, forceAuthHydrated, termsHydrated, versionCheckDone]);

  useEffect(() => {
    if (!sessionActive) {
      setCurrentScreen('Feed');
    }
  }, [sessionActive]);

  useEffect(() => {
    if (!sessionActive) return;
    if (pendingDmUserId) {
      setCurrentScreen('Messages');
      return;
    }
    if (pendingProfileHandle) {
      setCurrentScreen('FocusNetwork');
    }
  }, [sessionActive, pendingDmUserId, pendingProfileHandle]);

  const username =
    profile?.fullName ||
    auth?.displayName ||
    auth?.fullName ||
    (typeof userId === 'string' ? userId : userId ? String(userId) : '') ||
    'misafir';

  // ✅ EK: Paylaşımdan gelen içerik -> direkt Akış’a düşür (UploadScreen gerekmez)
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('viral_share_intent', async (payload: any) => {
      try {
        console.log('[share_intent] payload:', payload);

        // Akış’a zorla götür
        setCurrentScreen('Feed');

        // FeedScreen’in okuyacağı kuyruk anahtarı
        await AsyncStorage.setItem(
          PENDING_SHARE_TO_FEED_KEY,
          JSON.stringify({
            ts: Date.now(),
            payload: payload ?? null,
          }),
        );
      } catch (e) {
        console.warn('[share_intent] store failed:', e);
      }
    });

    return () => sub.remove();
  }, []);

  // ✅ EK: Onboarding bittiğinde “kayıt/giriş” ekranına ZORLA (misafir kafa karışıklığı biter)
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('viral_force_auth', async (_payload: any) => {
      try {
        // garanti: key yaz + state set
        await AsyncStorage.setItem(FORCE_AUTH_KEY, '1');
      } catch (e) {
        console.warn('[App] viral_force_auth set FORCE_AUTH_KEY failed:', e);
      } finally {
        setForceAuth(true);
        setCurrentScreen('Feed');
      }
    });

    return () => sub.remove();
  }, []);

  // ✅ EK: Hesap silme / hard logout sonrası direkt auth ekranına dön
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('forceLogout', async (_payload: any) => {
      try {
        await AsyncStorage.setItem(FORCE_AUTH_KEY, '1');
      } catch (e) {
        console.warn('[App] forceLogout set FORCE_AUTH_KEY failed:', e);
      } finally {
        setForceAuth(true);
        setCurrentScreen('Feed');
      }
    });

    return () => sub.remove();
  }, []);

  if (!authBooted || !onboardingHydrated || !ageHydrated || !forceAuthHydrated || !termsHydrated) {
    return (
      <View style={styles.loadingRoot}>
        <StatusBar barStyle="dark-content" />
        <Text style={styles.loadingText}>Viral hazırlanıyor...</Text>
      </View>
    );
  }

  if (!agePassed && !ageBlocked) {
    return (
      <View style={[styles.appRoot, styles.appRootDefault]}>
        <StatusBar barStyle="dark-content" />
        <AgeGateScreen
          minAge={16}
          onPassed={async (birthDateISO: string) => {
            try {
              await AsyncStorage.setItem(AGE_GATE_PASSED_KEY, '1');
              await AsyncStorage.setItem(AGE_GATE_BIRTH_KEY, birthDateISO);
            } catch (e) {
              console.warn('[App] age gate save error:', e);
            }
            setAgePassed(true);
            setAgeBlocked(false);
          }}
          onRejected={() => {
            setAgeBlocked(true);
          }}
        />
      </View>
    );
  }

  if (ageBlocked) {
    return (
      <View style={[styles.loadingRoot, { paddingHorizontal: 24 }]}>
        <StatusBar barStyle="dark-content" />
        <Text style={[styles.authTitle, { textAlign: 'center' }]}>Üzgünüz</Text>
        <Text style={[styles.authSubtitle, { textAlign: 'center' }]}>
          Bu uygulama 16 yaş ve üzeri içindir.
        </Text>

        <TouchableOpacity
          style={[styles.authButton, { marginTop: 16 }]}
          onPress={() => setAgeBlocked(false)}
        >
          <Text style={styles.authButtonText}>Tekrar Dene</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!onboardingSeen) {
    return (
      <View style={[styles.appRoot, styles.appRootDefault]}>
        <StatusBar barStyle="light-content" />
        <OnboardingScreen onFinish={markOnboardingSeen} />
      </View>
    );
  }

  if (!termsAccepted) {
    return (
      <View style={[styles.appRoot, styles.appRootDefault]}>
        <StatusBar barStyle="dark-content" />
        <TermsScreen onAccept={handleAcceptTerms} />
      </View>
    );
  }

  if (forceAuth) {
    return (
      <View style={[styles.appRoot, styles.appRootDefault]}>
        <StatusBar barStyle="dark-content" />
        <AuthScreen onAuthed={clearForceAuth} />
      </View>
    );
  }

  let content: React.ReactNode = null;

  if (currentScreen === 'Feed') {
    content = <FeedScreen go={screen => setCurrentScreen(screen)} />;
  } else if (currentScreen === 'Upload') {
    content = <UploadScreen onShared={() => setCurrentScreen('Feed')} />;
  } else if (currentScreen === 'Chains') {
    content = <ChainsScreen />;
  } else if (currentScreen === 'Tasks') {
    content = <TasksScreen go={screen => setCurrentScreen(screen)} />;
  } else if (currentScreen === 'Profile') {
    content = <ProfileScreen goToInstagramLogs={() => setCurrentScreen('InstagramLogs')} />;
  } else if (currentScreen === 'InstagramLogs') {
    content = <InstagramLogsScreen onClose={() => setCurrentScreen('Profile')} />;
  } else if (currentScreen === 'FocusNetwork') {
    content = (
      <FocusNetworkScreen
        onClose={() => setCurrentScreen('Feed')}
        initialHandle={pendingProfileHandle}
        onInitialHandleConsumed={() => setPendingProfileHandle(null)}
        onMessageUser={user => {
          setPendingDmUserId(user.id);
          setCurrentScreen('Messages');
        }}
      />
    );
  } else if (currentScreen === 'Messages') {
    content = (
      <MessagesScreen
        initialUserId={pendingDmUserId}
        onClose={() => {
          setPendingDmUserId(null);
          setCurrentScreen('Feed');
        }}
        onUnreadCountChange={setDmUnreadCount}
      />
    );
  }

  const isFeed = currentScreen === 'Feed';

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.appRoot, isFeed ? styles.appRootFeedDark : styles.appRootDefault]}>
      <StatusBar barStyle={isFeed ? 'light-content' : 'dark-content'} />

      {__DEV__ && lastError ? (
        <View style={styles.debugBar}>
          <Text style={styles.debugText}>Auth error: {String(lastError)}</Text>
        </View>
      ) : null}

      <TopBar
        current={currentScreen}
        username={username}
        dmUnreadCount={dmUnreadCount}
        onNavigate={screen => {
          if (screen !== 'Messages') setPendingDmUserId(null);
          setCurrentScreen(screen);
        }}
        onMessages={() => {
          setPendingDmUserId(null);
          setCurrentScreen('Messages');
        }}
        onLogout={handleLogout}
      />

      <View style={[styles.screenContainer, isFeed && styles.screenContainerFeedDark]}>
        {content}
      </View>
      <BottomBar current={currentScreen} onNavigate={screen => { setPendingDmUserId(null); setCurrentScreen(screen); }} />
    </SafeAreaView>
  );
};

const App: React.FC = () => <SafeAreaProvider><AppContent /></SafeAreaProvider>;
export default App;

/* ----------------- Stiller ----------------- */

const styles = StyleSheet.create({
  brandBar: { height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  wordmark: { fontSize: 26, fontWeight: '800', letterSpacing: -1 },
  iconAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  navBadge: { position: 'absolute', right: 1, top: 2, minWidth: 15, height: 15, paddingHorizontal: 3, borderRadius: 8, backgroundColor: '#E50914', alignItems: 'center', justifyContent: 'center' },
  navBadgeText: { color: '#FFF', fontSize: 9, fontWeight: '700' },
  bottomNav: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, minHeight: 58 },
  bottomNavItem: { flex: 1, minHeight: 58, justifyContent: 'center', alignItems: 'center', gap: 4 },
  bottomNavLabel: { fontSize: 10, fontWeight: '600' },
  appRoot: { flex: 1 },
  appRootDefault: {
    backgroundColor: '#f7f7f7',
  },
  appRootFeedDark: {
    backgroundColor: '#0B0C10',
  },
  screenContainer: { flex: 1 },
  screenContainerFeedDark: { backgroundColor: '#0B0C10' },

  /* Auth screen */
  authRoot: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'stretch',
    backgroundColor: '#f7f7f7',
  },
  authTitle: {
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 8,
    color: '#111',
  },
  authSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  authLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
    marginTop: 4,
  },
  authInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#fff',
    color: '#111',
    marginBottom: 8,
  },
  authButton: {
    marginTop: 12,
    backgroundColor: '#111',
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
  },
  authButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  authPasswordHint: {
    fontSize: 11,
    color: '#777',
  },
  authPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  authCountryBox: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#fafafa',
    marginRight: 8,
  },
  authCountryCodeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#333',
  },
  authPhoneInput: {
    flex: 1,
    marginBottom: 0,
  },
  authLinkBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  authLinkText: {
    fontSize: 13,
    color: '#1565c0',
    fontWeight: '600',
  },

  termsRoot: {
    flex: 1,
    backgroundColor: '#f7f7f7',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
  },
  termsScrollContent: {
    paddingBottom: 20,
  },
  termsTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#111',
    marginBottom: 8,
  },
  termsSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 14,
  },
  termsCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#eee',
    padding: 14,
    marginBottom: 10,
  },
  termsCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111',
    marginBottom: 6,
  },
  termsBody: {
    fontSize: 13,
    lineHeight: 20,
    color: '#444',
  },
  termsFootnote: {
    fontSize: 12,
    lineHeight: 18,
    color: '#666',
    marginTop: 4,
    marginBottom: 14,
  },
  termsAcceptButton: {
    backgroundColor: '#E50914',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
  },
  termsAcceptButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },

  authPasswordRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  authPasswordInput: {
    flex: 1,
    marginBottom: 0,
  },
  authShowPasswordBtn: {
    marginLeft: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#f0f0f0',
  },
  authShowPasswordText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#444',
  },

  resetChannelRow: {
    flexDirection: 'row',
    marginBottom: 8,
    gap: 8,
  },
  resetChannelChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#fff',
  },
  resetChannelChipActive: {
    borderColor: '#1565c0',
    backgroundColor: '#e3f2fd',
  },
  resetChannelText: {
    fontSize: 12,
    color: '#333',
  },
  resetChannelTextActive: {
    fontWeight: '700',
    color: '#0d47a1',
  },

  /* Top bar */
  topBar: {
    paddingTop: 12,
    paddingBottom: 8,
    paddingHorizontal: 16,
    backgroundColor: '#0B0C10',
    borderBottomWidth: 1,
    borderBottomColor: '#1E2235',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  topUser: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    maxWidth: '55%',
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topMessages: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#22263A',
  },
  topMessagesActive: { backgroundColor: '#E50914' },
  topUnreadBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    marginLeft: 5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  topUnreadBadgeText: { fontSize: 9, fontWeight: '800', color: '#E50914' },
  topLogout: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#22263A',
  },
  topLogoutText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  topTabsRow: {
    flexDirection: 'row',
    gap: 6,
    width: '100%',
  },
  topTab: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#151824',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTabActive: {
    backgroundColor: '#E50914',
  },
  topTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#D0D4E4',
    flexShrink: 1,
    textAlign: 'center',
  },
  topTabTextActive: {
    color: '#FFFFFF',
  },

  /* Loading */
  loadingRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f7f7f7',
  },
  loadingText: {
    fontSize: 16,
    color: '#555',
  },

  /* Debug bar */
  debugBar: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#330000',
  },
  debugText: {
    fontSize: 12,
    color: '#ffaaaa',
  },
});