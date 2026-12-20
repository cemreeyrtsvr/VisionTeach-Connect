// Last 7 days at a glance + reading flags (a calm list of things to watch, never a diagnosis).
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Check, MessageCircle } from 'lucide-react';
import { api } from '@/api/client';
import { qk, qkTeacherReading } from '@/api/queryKeys';
import type { Summary, TeacherReadingFlags } from '@/api/types';
import { AsyncView, Callout, Card, EmptyState, List, ListItem, Meta, PageHeader, Pill, Stat, StatGrid, Table } from '@/components';
import { PATHS, to } from '@/routes/paths';
import { NeedClass, useHasClass } from './NeedClass';
import s from './Summary.module.css';
import r from './Row.module.css';

export default function TeacherSummary() {
  const hasClass = useHasClass();
  const q = useQuery({ queryKey: qk.teacher.summary, enabled: hasClass, queryFn: ({ signal }) => api<Summary>('/teacher/summary', { signal }) });
  return (
    <>
      <PageHeader title="Haftalık özet" lead="Son 7 gün." />
      {hasClass ? (
        <>
          <AsyncView query={q}>{d => <Body d={d} />}</AsyncView>
          <ReadingFlags />
        </>
      ) : <NeedClass />}
    </>
  );
}

function Body({ d }: { d: Summary }) {
  const wrong = d.hard.reduce((n, h) => n + h.wrong, 0);
  return (
    <>
      <StatGrid>
        <Stat value={d.homework.length} label="Ödev" />
        <Stat value={d.week ? `${d.week.families}/${d.total}` : '–'} label="Etkinlik yapan aile" meter={d.week ? { value: d.week.families, max: d.total } : undefined} />
        <Stat value={wrong} label="Yanlış cevap" />
        <Stat value={d.waiting.length} label="Cevap bekleyen mesaj" />
      </StatGrid>

      <div className="dash">
        <div>
          <section aria-labelledby="hw-h">
            <h2 id="hw-h">Ödev durumu</h2>
            {d.homework.length ? (
              <Table label="Ödev durumu tablosu">
                <thead><tr><th scope="col">Ödev</th><th scope="col">Teslim</th><th scope="col">Evde kontrol</th></tr></thead>
                <tbody>
                  {d.homework.map(h => (
                    <tr key={h.id}>
                      <th scope="row"><Link to={to(PATHS.teacherPost, { id: h.id })}>{h.title}</Link></th>
                      <td>{h.done} / {d.total}</td>
                      <td>{h.checked} / {d.total}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : <EmptyState icon={<BookOpen />}>Bu hafta ödev yok.</EmptyState>}
          </section>

          <section aria-labelledby="hard-h">
            <h2 id="hard-h">Zorlanılan konular</h2>
            {d.hard.length
              ? <List>{d.hard.map(h => <ListItem key={h.title} title={h.title} end={<Pill tone="bad">{h.wrong} yanlış</Pill>} />)}</List>
              : <p className="muted">Yanlış cevap kaydı yok.</p>}
          </section>
        </div>
        <div>
          {d.notes.length > 0 && (
            <section aria-labelledby="notes-h">
              <h2 id="notes-h">Velilerin notları</h2>
              <List>{d.notes.map((n, i) => <ListItem key={i} title={n.name} sub={n.note} />)}</List>
              <p className="hint">Bu notlar gelecek haftanın etkinlik önerilerine eklenir.</p>
            </section>
          )}

          <section aria-labelledby="wait-h">
            <h2 id="wait-h">Cevap bekleyen mesajlar</h2>
            {d.waiting.length
              ? <List>{d.waiting.map(m => <ListItem key={m.id} to={to(PATHS.teacherThread, { studentId: m.id })} icon={<MessageCircle />} title={m.name + ' velisi'} sub={<>{m.body || 'Sesli mesaj'}{m.kind !== 'msg' && <span className={r.pills}><Pill tone="info">{m.kind === 'meeting' ? 'Görüşme isteği' : 'Okunamayan belge'}</Pill></span>}</>} />)}</List>
              : <p className="muted">Hepsi cevaplandı.</p>}
          </section>
        </div>
      </div>
    </>
  );
}

// Own query and own error state: a failure here must not hide the summary above.
function ReadingFlags() {
  const q = useQuery({ queryKey: qkTeacherReading.flags, queryFn: ({ signal }) => api<TeacherReadingFlags>('/teacher/reading-flags', { signal }) });
  return (
    <section aria-labelledby="flags-h">
      <h2 id="flags-h">Dikkat edilecek işaretler</h2>
      <AsyncView query={q}>
        {f => (
          <>
            <Callout tone="info"><p>{f.notice}</p></Callout>
            {f.students.length ? (
              f.students.map(st => (
                <Card key={st.id} as="div" level={3} className={s.flag}>
                  <div className={s.flagHead}>
                    <span className={s.avatar} aria-hidden="true">{st.avatar}</span>
                    <h3>{st.name}</h3>
                  </div>
                  <Meta>
                    <Pill tone="info">{st.count} okuma</Pill>
                    <Pill>Ortanca hız: dakikada {st.medianWpm} kelime</Pill>
                    {st.classMedian != null && <Pill>Sınıf ortancası: {st.classMedian}</Pill>}
                  </Meta>
                  <ul className={s.reasons}>{st.reasons.map((r, i) => <li key={i}>{r.text}</li>)}</ul>
                  <Link to={to(PATHS.teacherThread, { studentId: st.id })}>{st.name} velisine yaz</Link>
                </Card>
              ))
            ) : <p className="muted"><Check aria-hidden="true" size={16} /> Şu an dikkat edilecek bir işaret yok.</p>}
          </>
        )}
      </AsyncView>
    </section>
  );
}
