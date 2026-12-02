import { useEffect, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { restoreRememberedUser, signIn, signUp } from '@/services/auth';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';

function getPasswordRequirements(password: string) {
  return [
    { label: 'At least 9 characters', met: password.length >= 9 },
    { label: 'An uppercase letter (A–Z)', met: /[A-Z]/.test(password) },
    { label: 'A lowercase letter (a–z)', met: /[a-z]/.test(password) },
    { label: 'A number (0–9)', met: /[0-9]/.test(password) },
    { label: 'A symbol (for example, ! or #)', met: /[^A-Za-z0-9\s]/.test(password) },
  ];
}

function navigateForRole(role: string): boolean {
  if (role === 'super_admin') {
    router.replace('/dashboard/super-admin');
    return true;
  }
  if (role === 'operator') {
    router.replace('/dashboard/operator');
    return true;
  }
  return false;
}

export default function LoginScreen() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let isActive = true;

    restoreRememberedUser()
      .then((user) => {
        if (isActive && user && !navigateForRole(user.role)) {
          setMessage('This account does not have a supported access role.');
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (isActive) {
          setIsRestoringSession(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  async function handleSubmit() {
    if (isSubmitting) {
      return;
    }

    if (!email.trim() || !password || (mode === 'register' && (!name.trim() || !passwordConfirmation))) {
      setMessage(mode === 'login'
        ? 'Enter your email address and password to continue.'
        : 'Complete all fields to create your account.');
      return;
    }

    if (mode === 'register' && password !== passwordConfirmation) {
      setMessage('The passwords do not match.');
      return;
    }

    if (mode === 'register' && getPasswordRequirements(password).some((rule) => !rule.met)) {
      setMessage('Choose a password that meets all the requirements below.');
      return;
    }

    setIsSubmitting(true);

    try {
      const result = mode === 'login'
        ? await signIn(email, password, rememberMe)
        : await signUp(name, email, password, passwordConfirmation);

      if (!navigateForRole(result.user.role)) {
        setMessage('This account does not have a supported access role.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}><Text style={styles.bolt}>ϟ</Text></View>
            <Text style={styles.brand}>EV CHARGE</Text>
          </View>

          <View style={styles.hero}>
            <View style={styles.artCircle}>
              <View style={styles.charger}><Text style={styles.chargerBolt}>ϟ</Text><View style={styles.chargerBase} /></View>
              <View style={styles.cable} />
              <View style={styles.spark} />
            </View>
            <Text style={styles.eyebrow}>CHARGING MANAGEMENT SYSTEM</Text>
            <Text style={styles.title}>Powering a{ '\n' }connected future.</Text>
            <Text style={styles.subtitle}>Sign in to manage your charging network, operators, and energy.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{mode === 'login' ? 'Welcome back' : 'Create an account'}</Text>
            <Text style={styles.cardHint}>
              {mode === 'login' ? 'Sign in to your account to continue.' : 'Create an Operator account to get started.'}
            </Text>
            {mode === 'register' ? (
              <>
                <Text style={styles.label}>Full name</Text>
                <View style={styles.inputContainer}>
                  <SymbolView
                    name={{ ios: 'person.fill', android: 'person', web: 'person' }}
                    size={18}
                    tintColor={green}
                    style={styles.inputSymbol}
                  />
                  <TextInput
                    accessibilityLabel="Full name"
                    autoCapitalize="words"
                    autoComplete="name"
                    onChangeText={(value) => { setName(value); setMessage(''); }}
                    placeholder="Your full name"
                    placeholderTextColor="#9AA69F"
                    returnKeyType="next"
                    style={styles.inputField}
                    textContentType="name"
                    value={name}
                  />
                </View>
              </>
            ) : null}
            <Text style={styles.label}>Email address</Text>
            <View style={styles.inputContainer}>
              <SymbolView
                name={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }}
                size={18}
                tintColor={green}
                style={styles.inputSymbol}
              />
              <TextInput
                accessibilityLabel="Email address"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                onChangeText={(value) => { setEmail(value); setMessage(''); }}
                placeholder="you@example.com"
                placeholderTextColor="#9AA69F"
                returnKeyType="next"
                style={styles.inputField}
                textContentType="emailAddress"
                value={email}
              />
            </View>
            <Text style={styles.label}>{mode === 'login' ? 'Password' : 'Create password'}</Text>
            <View style={styles.inputContainer}>
              <SymbolView
                name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
                size={18}
                tintColor={green}
                style={styles.inputSymbol}
              />
              <TextInput
                accessibilityLabel="Password"
                autoCapitalize="none"
                onChangeText={(value) => { setPassword(value); setMessage(''); }}
                onSubmitEditing={() => { void handleSubmit(); }}
                placeholder="Enter your password"
                placeholderTextColor="#9AA69F"
                returnKeyType="done"
                secureTextEntry={!showPassword}
                style={styles.inputField}
                textContentType="password"
                value={password}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Mask password' : 'Unmask password'}
                accessibilityHint="Shows or hides the password."
                style={styles.visibilityButton}
                onPress={() => setShowPassword((value) => !value)}>
                <SymbolView
                  name={{ ios: showPassword ? 'eye' : 'eye.slash', android: showPassword ? 'visibility' : 'visibility_off', web: showPassword ? 'visibility' : 'visibility_off' }}
                  size={20}
                  tintColor={ink}
                />
              </Pressable>
            </View>
            {mode === 'login' ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberMe }}
                onPress={() => setRememberMe((current) => !current)}
                style={styles.rememberRow}>
                <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                  {rememberMe ? <Text style={styles.checkboxMark}>✓</Text> : null}
                </View>
                <View>
                  <Text style={styles.rememberTitle}>Remember me</Text>
                  <Text style={styles.rememberHint}>Stay signed in on this device</Text>
                </View>
              </Pressable>
            ) : null}
            {mode === 'register' ? (
              <View style={styles.passwordRequirements}>
                <Text style={styles.requirementsTitle}>Password must have:</Text>
                {getPasswordRequirements(password).map((rule) => (
                  <Text key={rule.label} style={[styles.requirement, rule.met && styles.requirementMet]}>
                    {rule.met ? '✓' : '•'} {rule.label}
                  </Text>
                ))}
              </View>
            ) : null}
            {mode === 'register' ? (
              <>
                <Text style={styles.label}>Confirm password</Text>
                <View style={styles.inputContainer}>
                  <SymbolView
                    name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
                    size={18}
                    tintColor={green}
                    style={styles.inputSymbol}
                  />
                  <TextInput
                    accessibilityLabel="Confirm password"
                    autoCapitalize="none"
                    onChangeText={(value) => { setPasswordConfirmation(value); setMessage(''); }}
                    onSubmitEditing={() => { void handleSubmit(); }}
                    placeholder="Re-enter your password"
                    placeholderTextColor="#9AA69F"
                    returnKeyType="done"
                    secureTextEntry={!showPasswordConfirmation}
                    style={styles.inputField}
                    textContentType="newPassword"
                    value={passwordConfirmation}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={showPasswordConfirmation ? 'Mask confirm password' : 'Unmask confirm password'}
                    accessibilityHint="Shows or hides the confirmation password."
                    style={styles.visibilityButton}
                    onPress={() => setShowPasswordConfirmation((value) => !value)}>
                    <SymbolView
                      name={{ ios: showPasswordConfirmation ? 'eye' : 'eye.slash', android: showPasswordConfirmation ? 'visibility' : 'visibility_off', web: showPasswordConfirmation ? 'visibility' : 'visibility_off' }}
                      size={20}
                      tintColor={ink}
                    />
                  </Pressable>
                </View>
              </>
            ) : null}
            {message ? <Text style={styles.message}>{message}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={isSubmitting || isRestoringSession}
              onPress={() => { void handleSubmit(); }}
              style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, (isSubmitting || isRestoringSession) && styles.buttonDisabled]}>
              <Text style={styles.buttonText}>
                {isRestoringSession ? 'Checking sign-in…' : isSubmitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
              </Text>
              {!isSubmitting && !isRestoringSession ? <Text style={styles.arrow}>→</Text> : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={isSubmitting}
              onPress={() => { setMode(mode === 'login' ? 'register' : 'login'); setMessage(''); }}
              style={styles.modeToggle}>
              <Text style={styles.modeToggleText}>
                {mode === 'login' ? 'New here? Create an Operator account' : 'Already registered? Sign in'}
              </Text>
            </Pressable>
            <View style={styles.infoRow}>
              <View style={styles.infoDot} />
              <Text style={styles.infoText}>Super Admin access is assigned separately.</Text>
            </View>
          </View>
          <Text style={styles.footer}>EV Charging Management System</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: '#F4F7F4' },
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: green },
  bolt: { color: '#FFF', fontSize: 23, fontWeight: '800' },
  brand: { color: ink, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  hero: { alignItems: 'center', paddingTop: 19 },
  artCircle: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#E5F4EB', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  charger: { width: 48, height: 65, borderWidth: 4, borderColor: green, borderRadius: 12, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  chargerBolt: { color: green, fontSize: 31, fontWeight: '800' },
  chargerBase: { position: 'absolute', bottom: -10, width: 26, height: 5, borderRadius: 3, backgroundColor: green },
  cable: { position: 'absolute', right: 21, top: 42, width: 15, height: 29, borderTopWidth: 3, borderRightWidth: 3, borderColor: green, borderTopRightRadius: 9 },
  spark: { position: 'absolute', top: 17, right: 27, width: 7, height: 7, borderRadius: 4, backgroundColor: '#D9A638' },
  eyebrow: { color: green, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: ink, fontSize: 30, lineHeight: 36, letterSpacing: -0.7, fontWeight: '800', textAlign: 'center', marginTop: 8 },
  subtitle: { maxWidth: 310, color: muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 9 },
  card: { width: '100%', marginTop: 21, padding: 22, borderRadius: 22, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#EAF0EB', shadowColor: '#153A25', shadowOpacity: 0.06, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  cardTitle: { color: ink, fontSize: 20, fontWeight: '700' },
  cardHint: { color: muted, fontSize: 13, marginTop: 5, marginBottom: 20 },
  label: { color: ink, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  inputContainer: { height: 48, width: '100%', flexDirection: 'row', alignItems: 'center', borderRadius: 10, borderWidth: 1.5, borderColor: '#BDE9D9', backgroundColor: '#F8FFFB', paddingLeft: 12, paddingRight: 8, marginBottom: 16 },
  inputSymbol: { width: 20, height: 20, marginRight: 10 },
  inputField: { flex: 1, height: '100%', paddingVertical: 0, color: ink, fontSize: 14 },
  visibilityButton: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', marginTop: -4, marginBottom: 14, paddingVertical: 3 },
  checkbox: { width: 19, height: 19, borderRadius: 5, borderWidth: 1.5, borderColor: '#AAB8AF', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  checkboxChecked: { borderColor: green, backgroundColor: green },
  checkboxMark: { color: '#FFFFFF', fontSize: 13, lineHeight: 15, fontWeight: '800' },
  rememberTitle: { color: ink, fontSize: 12, fontWeight: '700' },
  rememberHint: { color: muted, fontSize: 10, marginTop: 2 },
  passwordRequirements: { marginTop: -8, marginBottom: 14, paddingLeft: 2 },
  requirementsTitle: { color: muted, fontSize: 11, fontWeight: '600', marginBottom: 3 },
  requirement: { color: muted, fontSize: 11, lineHeight: 17 },
  requirementMet: { color: green },
  message: { color: '#C62828', fontSize: 12, lineHeight: 17, marginTop: -4, marginBottom: 12 },
  button: { height: 52, borderRadius: 13, backgroundColor: green, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  buttonPressed: { backgroundColor: '#116A40', opacity: 0.92 },
  buttonText: { flex: 1, color: '#FFF', fontSize: 15, fontWeight: '700', textAlign: 'center', paddingLeft: 16 },
  arrow: { color: '#FFF', fontSize: 20, fontWeight: '600' },
  buttonDisabled: { opacity: 0.75 },
  modeToggle: { alignItems: 'center', paddingVertical: 12 },
  modeToggleText: { color: green, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  infoRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: 6 },
  infoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: green },
  infoText: { color: muted, fontSize: 10, textAlign: 'center' },
  footer: { color: '#87938C', fontSize: 11, textAlign: 'center', marginTop: 18 },
});
