/** Customer identity card + edit form for name/email; login phone is read-only. */
import React, { useState } from 'react';
import { View } from 'react-native';
import { radius, space } from '../../design-system/generated/tokens';
import { Button } from '../../design-system/ui/Button';
import { Field } from '../../design-system/ui/Field';
import { Notice } from '../../design-system/ui/Notice';
import { Text } from '../../design-system/ui/Text';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../../store';
import { makeStyles } from '../../theme/makeStyles';
import {
  checkCustomerName,
  nameCopy,
  nameMessage,
  normalizeCustomerName,
  type NameProblem,
} from './customerName';
import { checkCustomerEmail, profileEditCopy } from './profileEdit';
import { updateCustomerProfile } from './profileService';
export function EditableName() {
  const s = useStyles();
  const { lang, rtlRow, t } = useI18n();
  const { profile, refreshProfile } = useAuth();
  const nameText = nameCopy[lang];
  const copy = profileEditCopy[lang];
  const currentName = profile?.fullName ?? '';
  const currentEmail = profile?.email ?? '';
  const phone = profile?.phoneNumber ?? '';
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(currentName);
  const [emailDraft, setEmailDraft] = useState(currentEmail);
  const [nameProblem, setNameProblem] = useState<NameProblem | null>(null);
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = () => {
    setNameDraft(currentName);
    setEmailDraft(currentEmail);
    setNameProblem(null);
    setEmailInvalid(false);
    setFailed(false);
    setSaved(false);
    setEditing(true);
  };
  const cancel = () => {
    setEditing(false);
    setNameProblem(null);
    setEmailInvalid(false);
    setFailed(false);
  };
  const submit = async () => {
    if (busy) return;
    const nc = checkCustomerName(nameDraft);
    const ec = checkCustomerEmail(emailDraft);
    setNameProblem(nc.problem);
    setEmailInvalid(!ec.valid);
    if (!nc.valid || !ec.valid) return;
    const nameChanged = nc.value !== normalizeCustomerName(currentName);
    const emailChanged = ec.value !== (currentEmail || '').trim().toLowerCase();
    if (!nameChanged && !emailChanged) {
      setEditing(false);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await updateCustomerProfile(nc.value, ec.value);
      try {
        await refreshProfile();
      } catch {}
      setSaved(true);
      setEditing(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const displayName = currentName || t('guest');
  const initials = displayName.trim().charAt(0).toUpperCase();
  return (
    <View style={s.card}>
      <View style={[s.identity, rtlRow]}>
        <View style={s.avatar}>
          <Text variant="title" tone="onEmber">
            {initials}
          </Text>
        </View>
        <View style={s.identityBody}>
          <Text variant="heading" numberOfLines={1}>
            {displayName}
          </Text>
          {currentEmail ? (
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {currentEmail}
            </Text>
          ) : null}
        </View>
        {!editing ? (
          <Button
            label={copy.edit}
            variant="secondary"
            size="md"
            onPress={open}
            accessibilityLabel={copy.edit}
          />
        ) : null}
      </View>
      {editing ? (
        <View style={s.editor}>
          <Field
            id="profile-full-name"
            label={nameText.label}
            required
            value={nameDraft}
            onChangeText={(v) => {
              setNameDraft(v);
              if (nameProblem) setNameProblem(null);
            }}
            onBlur={() => setNameProblem(checkCustomerName(nameDraft).problem)}
            error={nameMessage(nameProblem, lang)}
            placeholder={nameText.placeholder}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="next"
          />
          <Field
            id="profile-email"
            label={copy.email}
            value={emailDraft}
            onChangeText={(v) => {
              setEmailDraft(v);
              if (emailInvalid) setEmailInvalid(false);
            }}
            onBlur={() => setEmailInvalid(!checkCustomerEmail(emailDraft).valid)}
            error={emailInvalid ? copy.invalidEmail : null}
            placeholder={copy.emailPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          <Field
            id="profile-phone"
            label={copy.phone}
            value={phone}
            onChangeText={() => {}}
            disabled
            hint={copy.phoneHint}
            numeric
          />
          {failed ? <Notice title={copy.failed} tone="blocking" /> : null}
          <View style={[s.actions, rtlRow]}>
            <Button
              label={copy.save}
              onPress={() => {
                void submit();
              }}
              loading={busy}
              style={s.action}
            />
            <Button label={copy.cancel} variant="ghost" onPress={cancel} disabled={busy} style={s.action} />
          </View>
        </View>
      ) : null}
      {saved && !editing ? <Notice title={copy.saved} tone="success" /> : null}
    </View>
  );
}
const useStyles = makeStyles((c) => ({
  card: {
    gap: space.s3,
    backgroundColor: c.appSurface,
    borderRadius: radius.lg,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: c.appLine,
    padding: space.s4,
  },
  identity: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.s3 },
  identityBody: { flex: 1, gap: 2 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.ember,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  editor: { gap: space.s3 },
  actions: { flexDirection: 'row' as const, gap: space.s2 },
  action: { flex: 1 },
}));
