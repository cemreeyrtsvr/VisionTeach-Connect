// Today: the day at a glance. Summary (listenable), overdue-homework alerts, what is due, upcoming event,
// unread messages, the weekly-activity shortcut and (when autoBraille is on) new Braille files.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, BookOpen, CalendarDays, Camera, Clock, Layers, MessageCircle, Users, AlertTriangle } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { BrailleNew, CalendarItem, ParentPost, ParentSettings, ParentToday } from '@/api/types';
import { AsyncView, Loading, Button, ButtonLink, Callout, Card, EmptyState, List, ListItem, Meter, PageHeader, Pill, ReadAloud, Stat, StatGrid } from '@/components';
import { useSession } from '@/auth/session';
import { usePaged } from '@/hooks/usePaged';
import { fmtDate, KIND_LABEL, todayStr } from '@/lib/format';
import { PATHS, to } from '@/routes/paths';
import { BrailleMenu } from './BrailleMenu';
import { useRemind } from './parentActions';

const WEEK = 7 * 864e5;

export default function ParentTodayPage() {
  const q = useQuery({ queryKey: qk.parent.today, queryFn: ({ signal }) => api<ParentToday>('/parent/today', { signal }) });
  return (
    <>
      <PageHeader title="Bugün" lead={fmtDate(todayStr())} />
      <AsyncView query={q}>{d => <TodayBody d={d} />}</AsyncView>
    </>
  );
}

function TodayBody({ d }: { d: ParentToday }) {
  const { settings, child } = useSession();
  const remind = useRemind();
  const today = todayStr();
  const [now] = useState(Date.now);
  // Delivery state is not in /today; the first page of the homework list (shared with the Ödevler page) has it.
  const posts = usePaged<ParentPost>({ key: qk.parent.posts, path: '/parent/posts', limit: 20 });
  const cal = useQuery({ queryKey: qk.parent.calendar, queryFn: ({ signal }) => api<CalendarItem[]>('/parent/calendar', { signal }) });
  const auto = !!(settings as ParentSettings & { autoBraille?: boolean }).autoBraille;
  const braille = useQuery({
    queryKey: [...qk.parent.all, 'braille-new'],
    enabled: auto,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const k = `brailleSince:${child?.id}`;
      const r = await api<BrailleNew>(`/parent/braille/new?since=${Number(localStorage.getItem(k)) || 0}`, { signal });
      // shortcut: "new" means since the last successful load on this device; reloading after the cache expires hides them.
      localStorage.setItem(k, String(r.now));
      return r;
    },
  });

  const hw = d.posts.filter(p => p.kind === 'homework').length;
  const an = d.posts.length - hw;
  const week = d.week;
  const summary = `${d.child.name} için bu hafta ${hw} ödev, ${an} duyuru var. `
    + (d.unread ? `${d.unread} yeni mesajınız var. ` : '')
    + (week ? `Haftanın konusu: ${week.subject}, ${week.topic}. ${week.total} etkinliğin ${week.done} tanesi yapıldı. ` : '')
    + (d.alarms.length ? 'Teslim edilmemiş ödev var.' : '');

  const recent = posts.items.filter(p => p.kind === 'homework' && now - p.created < WEEK);
  const delivered = recent.filter(p => p.done).length;
  const waiting = posts.items.filter(p => p.kind === 'homework' && !p.done && (p.due ?? '') >= today).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '')).slice(0, 5);
  const event = cal.data?.find(e => e.kind === 'event') ?? null;

  return (
    <>
      {d.alarms.map(a => (
        <Card key={a.id} tone="alert" icon={<AlertTriangle />}
          title={`${d.child.name} ${a.due === today ? 'bugün' : fmtDate(a.due) + ' günü'} “${a.title}” ödevini teslim etmedi.`}>
          <p>Şunlardan birini yapabilirsiniz:</p>
          <div className="actions">
            <ButtonLink to={to(PATHS.parentCheck, { id: a.id })} icon={<Users aria-hidden="true" />}>Birlikte bak</ButtonLink>
            <ButtonLink to={PATHS.parentMessages} variant="secondary" icon={<MessageCircle aria-hidden="true" />}>Öğretmene yaz</ButtonLink>
            <Button variant="ghost" icon={<Clock aria-hidden="true" />} onClick={() => void remind(`${a.title} ödevi`)}>1 saat sonra hatırlat</Button>
          </div>
        </Card>
      ))}

      {/* Wide screens: summary | stat tiles, then homework | event + activities. Groups keep the reading order. */}
      <div className="dash">
        <div>
          <Card title="Günün özeti" icon={<BookOpen />} tone="info">
            <ReadAloud text={summary} buttonLabel="Özeti dinle" />
          </Card>
        </div>
        <div>
          <StatGrid>
            <Stat to={PATHS.parentHomework} value={hw} label="Ödev" />
            <Stat to={PATHS.parentHomework} value={an} label="Duyuru" />
            <Stat to={PATHS.parentMessages} value={d.unread} label="Yeni mesaj" />
            <Stat to={PATHS.parentTogether} value={week ? `${week.done}/${week.total}` : '–'} label="Etkinlik" />
          </StatGrid>
        </div>
      </div>

      <div className="dash">
        <div>
          {d.unread > 0 && (
            <Callout tone="info" icon={<MessageCircle />}>
              <p>{d.unread} yeni mesajınız var.</p>
              <ButtonLink to={PATHS.parentMessages} variant="secondary">Mesajları aç</ButtonLink>
            </Callout>
          )}

          {!posts.query.isError && <h2>Teslim durumu</h2>}
          {posts.isLoading ? <Loading label="Ödevler yükleniyor…" /> : posts.query.isError ? null : (
            <>
              {recent.length > 0 && <Stat value={`${delivered}/${recent.length}`} label="Bu hafta teslim edilen ödev" meter={{ value: delivered, max: recent.length }} />}
              {waiting.length
                ? (
                  <List label="Teslim bekleyen ödevler">
                    {waiting.map(p => (
                      <ListItem key={p.id} to={to(PATHS.parentCheck, { id: p.id })} icon={<BookOpen />} title={p.title}
                        sub={`Teslim: ${fmtDate(p.due)}`} end={p.due === today ? <Pill tone="warn">Bugün teslim</Pill> : undefined} />
                    ))}
                  </List>
                )
                : <EmptyState icon={<BookOpen />}>Teslim bekleyen ödev yok.</EmptyState>}
            </>
          )}
        </div>
        <div>
          {event && (
            <Card title="Yaklaşan etkinlik" icon={<CalendarDays />}>
              <p><strong>{event.title}</strong><br />{fmtDate(event.due)}</p>
              {event.body && <p className="pre">{event.body}</p>}
              <ButtonLink to={PATHS.parentCalendar} variant="secondary">Takvimi aç</ButtonLink>
            </Card>
          )}

          <Card title="Haftanın etkinlikleri" icon={<Layers />}>
            {week ? (
              <>
                <p>Konu: <strong>{week.subject}</strong>, {week.topic}</p>
                <p>{week.total} etkinliğin {week.done} tanesi yapıldı.</p>
                <Meter value={week.done} max={week.total} />
                <ButtonLink to={PATHS.parentTogether} icon={<Users aria-hidden="true" />}>Etkinliklere git</ButtonLink>
              </>
            ) : <p>Bu hafta için onaylı etkinlik yok.</p>}
          </Card>

          {auto && braille.data && (
            <Card title="Yeni Braille dosyaları" icon={<BookOpen />}>
              {braille.data.items.length
                ? (
                  <ul className="list">
                    {braille.data.items.map(i => (
                      <li key={i.id} className="list-item">
                        <span className="grow"><span className="title">{i.title}</span><span className="sub">{KIND_LABEL[i.kind]}</span></span>
                        <BrailleMenu postId={i.id} title={i.title} />
                      </li>
                    ))}
                  </ul>
                )
                : <p>Yeni ödev yok.</p>}
            </Card>
          )}
        </div>
      </div>

      <h2>Son paylaşılanlar</h2>
      {d.posts.length
        ? (
          <List>
            {d.posts.map(p => (
              <ListItem key={p.id} to={p.kind === 'homework' ? to(PATHS.parentCheck, { id: p.id }) : PATHS.parentHomework}
                icon={p.kind === 'homework' ? <BookOpen /> : <Bell />} title={p.title}
                sub={KIND_LABEL[p.kind] + (p.due ? ' · Teslim ' + fmtDate(p.due) : '')} />
            ))}
          </List>
        )
        : <EmptyState icon={<BookOpen />}>Bu hafta paylaşılan bir şey yok.</EmptyState>}

      <p><ButtonLink to={PATHS.parentDocument} variant="ghost" icon={<Camera aria-hidden="true" />}>Okuyamadığım bir belgeyi okut</ButtonLink></p>
    </>
  );
}
