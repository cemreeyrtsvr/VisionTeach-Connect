// Teacher login and registration as two tabs (react-aria Tabs).
import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { api } from '@/api/client';
import type { TokenResponse } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/PageHeader';
import { BackLink } from '@/components/BackLink';
import { TextInput } from '@/components/Field';
import { Button } from '@/components/Button';
import { FormError, type FieldErrorLink } from '@/components/FormError';
import { PATHS } from '@/routes/paths';

const EMAIL = /^\S+@\S+\.\S+$/;

export default function TeacherLogin() {
  return (
    <div className="auth">
      <BackLink to={PATHS.home}>Geri</BackLink>
      <PageHeader title="Öğretmen girişi" />
      <Tabs className="tabs">
        <TabList aria-label="Giriş ya da kayıt" className="tab-list">
          <Tab id="login" className="tab">Giriş yap</Tab>
          <Tab id="register" className="tab">Kayıt ol</Tab>
        </TabList>
        <TabPanel id="login" className="tab-panel"><LoginForm /></TabPanel>
        <TabPanel id="register" className="tab-panel"><RegisterForm /></TabPanel>
      </Tabs>
      <p className="muted small center">Deneme hesabı: demo@okul.com · demo1234</p>
    </div>
  );
}

function LoginForm() {
  const { login } = useSession();
  const [f, setF] = useState({ email: '', password: '' });
  const [errs, setErrs] = useState<FieldErrorLink[]>([]);
  const m = useMutation({ mutationFn: () => api<TokenResponse>('/teacher/login', { body: f }), onSuccess: r => login(r.token) });
  const err = (id: string) => errs.find(e => e.id === id)?.message;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const list = [
      { id: 'tl-email', message: EMAIL.test(f.email) ? '' : 'Geçerli bir e-posta yazın.' },
      { id: 'tl-pass', message: f.password ? '' : 'Şifrenizi yazın.' },
    ].filter(x => x.message);
    setErrs(list);
    if (list[0]) document.getElementById(list[0].id)?.focus(); else m.mutate();
  };
  return (
    <form className="card" onSubmit={submit} noValidate>
      <TextInput id="tl-email" label="E-posta" type="email" name="email" autoComplete="email" required value={f.email} error={err('tl-email')}
        onChange={e => setF({ ...f, email: e.currentTarget.value })} />
      <TextInput id="tl-pass" label="Şifre" type="password" name="password" autoComplete="current-password" required value={f.password} error={err('tl-pass')}
        onChange={e => setF({ ...f, password: e.currentTarget.value })} />
      <FormError message={m.error?.message} />
      <Button type="submit" size="lg" block loading={m.isPending}>Giriş yap</Button>
    </form>
  );
}

function RegisterForm() {
  const { login } = useSession();
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [errs, setErrs] = useState<FieldErrorLink[]>([]);
  const m = useMutation({ mutationFn: () => api<TokenResponse>('/teacher/register', { body: f }), onSuccess: r => login(r.token) });
  const err = (id: string) => errs.find(e => e.id === id)?.message;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const list = [
      { id: 'tr-name', message: f.name.trim() ? '' : 'Adınızı yazın.' },
      { id: 'tr-email', message: EMAIL.test(f.email) ? '' : 'Geçerli bir e-posta yazın.' },
      { id: 'tr-pass', message: f.password.length >= 6 ? '' : 'Şifre en az 6 karakter olmalı.' },
    ].filter(x => x.message);
    setErrs(list);
    if (list[0]) document.getElementById(list[0].id)?.focus(); else m.mutate();
  };
  return (
    <form className="card" onSubmit={submit} noValidate>
      <FormError fields={errs.length > 1 ? errs : undefined} />
      <TextInput id="tr-name" label="Ad soyad" name="name" autoComplete="name" required value={f.name} error={err('tr-name')}
        onChange={e => setF({ ...f, name: e.currentTarget.value })} />
      <TextInput id="tr-email" label="E-posta" type="email" name="email" autoComplete="email" required value={f.email} error={err('tr-email')}
        onChange={e => setF({ ...f, email: e.currentTarget.value })} />
      <TextInput id="tr-pass" label="Şifre" hint="En az 6 karakter." type="password" name="password" autoComplete="new-password" required
        value={f.password} error={err('tr-pass')} onChange={e => setF({ ...f, password: e.currentTarget.value })} />
      <FormError message={m.error?.message} />
      <Button type="submit" size="lg" block loading={m.isPending}>Kayıt ol</Button>
    </form>
  );
}
