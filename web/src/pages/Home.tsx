// "/": landing (role choice) for visitors; for a session, its home — or the parent's next setup step.
// Push notifications open "/?open=check|messages|post&id=&student=" (docs/api/push.md); handled here.
import { useEffect } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { BookOpen, ChevronRight, Headphones, MessageCircle, School, Users, Volume2 } from 'lucide-react';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/PageHeader';
import { Loading } from '@/components/AsyncView';
import { SessionError } from './SessionError';
import { PATHS, ROLE_HOME, to } from '@/routes/paths';

export default function Home() {
  const s = useSession();
  const [params] = useSearchParams();
  const open = params.get('open'), student = params.get('student'), id = params.get('id');
  const kids = s.me?.role === 'parent' ? s.me.children : [];
  const target = kids.find(c => String(c.id) === student);
  useEffect(() => { if (target && s.child?.id !== target.id) s.setChild(target.id); }, [target, s]);

  if (s.status === 'anonymous') return <Landing />;
  if (s.status === 'loading') return <Loading />;
  if (s.status === 'error' || !s.role) return <SessionError />;
  if (s.gate) return <Navigate to={s.gate} replace />;
  if (s.role === 'parent' && open) {
    if (student && !target) return <Navigate to={ROLE_HOME.parent} replace />; // not this parent's child
    if (target && s.child?.id !== target.id) return <Loading />; // wait for the child switch
    if (open === 'check' && id) return <Navigate to={to(PATHS.parentCheck, { id })} replace />;
    if (open === 'messages') return <Navigate to={PATHS.parentMessages} replace />;
    if (open === 'post') return <Navigate to={PATHS.parentHomework} replace />;
  }
  return <Navigate to={ROLE_HOME[s.role]} replace />;
}

function Landing() {
  return (
    <div className="landing">
      <div className="hero">
        <img className="hero-mark" src="/icon.svg" alt="" width="72" height="72" />
        <PageHeader title="VisionTeach Connect" eyebrow="Okul ve aile, herkes için erişilebilir"
          lead="Görme engelli ve disleksili veliler, çocuklarının eğitimine eşit katılsın." />
      </div>
      <div className="choices">
        <Link className="choice" to={PATHS.parentLogin}>
          <span className="card-icon" aria-hidden="true"><Users /></span>
          <span><strong>Veli girişi</strong><span>Telefon numarası ile, şifresiz</span></span>
          <ChevronRight className="chev" aria-hidden="true" />
        </Link>
        <Link className="choice" to={PATHS.teacherLogin}>
          <span className="card-icon" aria-hidden="true"><School /></span>
          <span><strong>Öğretmen girişi</strong><span>E-posta ve şifre ile</span></span>
          <ChevronRight className="chev" aria-hidden="true" />
        </Link>
      </div>
      <div className="showcase">
        <h2>Öne çıkanlar</h2>
        <ul className="features">
          <li><Headphones aria-hidden="true" /><span><strong>Ödevi birlikte kontrol edin</strong>Cevaplar yalnızca velinin kulaklığına söylenir.</span></li>
          <li><Volume2 aria-hidden="true" /><span><strong>Baştan sona sesle</strong>Ekran okuyucuyla ve uygulama sesiyle kullanılır.</span></li>
          <li><BookOpen aria-hidden="true" /><span><strong>Kolay okuma modu</strong>Rahat yazı tipi, sade metin, renkli zemin.</span></li>
          <li><MessageCircle aria-hidden="true" /><span><strong>Öğretmenle tek yerden</strong>Mesaj, duyuru, takvim ve haftanın etkinlikleri.</span></li>
        </ul>
      </div>
      <p className="muted small landing-note">Öğrenciler velinin telefonundaki çocuk modundan ya da velinin verdiği QR kodla girer.</p>
    </div>
  );
}
