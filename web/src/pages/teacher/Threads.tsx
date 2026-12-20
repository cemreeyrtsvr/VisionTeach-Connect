// Parent conversations. Meeting requests and "Bunu okuyamadım" messages are marked with an icon AND a text label.
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CircleHelp, MessageCircle } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { MessageKind, TeacherStudent, Thread } from '@/api/types';
import { AsyncView, EmptyState, List, ListItem, PageHeader, Pill } from '@/components';
import { fmtTime } from '@/lib/format';
import { PATHS, to } from '@/routes/paths';
import { NeedClass, useHasClass } from './NeedClass';
import r from './Row.module.css';

export const KIND_BADGE: Record<MessageKind, { label: string; icon: React.ReactNode } | null> = {
  msg: null,
  meeting: { label: 'Görüşme isteği', icon: <CalendarClock /> },
  unreadable: { label: 'Okunamayan belge', icon: <CircleHelp /> },
};

export default function TeacherThreads() {
  const hasClass = useHasClass();
  const threads = useQuery({ queryKey: qk.teacher.threads, enabled: hasClass, queryFn: ({ signal }) => api<Thread[]>('/teacher/threads', { signal }) });
  const students = useQuery({ queryKey: qk.teacher.students, enabled: hasClass, queryFn: ({ signal }) => api<TeacherStudent[]>('/teacher/students', { signal }) });
  const unread = threads.data?.reduce((n, t) => n + t.unseen, 0) ?? 0;
  return (
    <>
      <PageHeader title="Mesajlar" lead={threads.data ? (unread ? `${unread} okunmamış mesaj var.` : 'Okunmamış mesaj yok.') : 'Velilerle yazışmalar.'} />
      {hasClass ? (
        <>
          <AsyncView query={threads}>
            {list => list.length ? (
              <List label="Konuşmalar">
                {list.map(t => {
                  const badge = KIND_BADGE[t.kind];
                  return (
                    <ListItem key={t.id} to={to(PATHS.teacherThread, { studentId: t.id })} icon={badge?.icon ?? <MessageCircle />}
                      title={t.name + ' velisi'}
                      sub={<>
                        {`${t.from_role === 'teacher' ? 'Siz: ' : ''}${t.body || 'Sesli mesaj'} · ${fmtTime(t.created)}`}
                        {(badge || t.unseen > 0) && <span className={r.pills}>{badge && <Pill tone="info">{badge.label}</Pill>}{t.unseen > 0 && <Pill tone="warn">{t.unseen} yeni</Pill>}</span>}
                      </>} />
                  );
                })}
              </List>
            ) : <EmptyState icon={<MessageCircle />}>Henüz mesaj yok.</EmptyState>}
          </AsyncView>
          <section aria-labelledby="new-h">
            <h2 id="new-h">Yeni konuşma</h2>
            <AsyncView query={students}>
              {all => {
                const open = new Set(threads.data?.map(t => t.id));
                const fresh = all.filter(x => x.parent && !open.has(x.id));
                return fresh.length
                  ? <List label="Yeni konuşma başlatılabilecek veliler">{fresh.map(x => <ListItem key={x.id} to={to(PATHS.teacherThread, { studentId: x.id })} title={x.name + ' velisi'} sub={x.parent} />)}</List>
                  : <p className="muted">Konuşma başlatılacak başka veli yok.</p>;
              }}
            </AsyncView>
          </section>
        </>
      ) : <NeedClass />}
    </>
  );
}
