import { ArrowUpRight } from 'lucide-react';
import { Link } from 'wouter';
import { PageHead } from '@/components/bits';
import { useLanguage } from '@/lib/language';

const SOURCE_URL = 'https://www.jusoor.ngo/career-development-program';

const IMPACT = [
  { value: '28', label: 'employment opportunities secured' },
  { value: '185', label: 'community members' },
  { value: '57%', label: 'women’s participation' },
];

const PROJECTS = [
  {
    number: '01',
    title: 'Tech Elevation Pathways',
    description: 'A pathway for junior engineers to build hands-on experience and accelerate their careers toward more senior roles.',
    href: 'https://www.jusoor.ngo/our-work/tech-elevation-pathways',
  },
  {
    number: '02',
    title: 'Future Skills',
    description: 'Learning in critical thinking, problem-solving, creativity, and collaboration, supported by 21st-century skills and tools.',
    href: 'https://www.jusoor.ngo/our-work/future-skills',
  },
  {
    number: '03',
    title: 'Remote Talent Pathways — Jusoor Elkom',
    description: 'Connecting Syrian and Levantine talent with remote employers, with training for talent and guidance for employers.',
    href: 'https://www.jusoor.ngo/our-work/remote-talent-pathways-project-jusoor-elkom',
  },
  {
    number: '04',
    title: 'Skills to Work',
    description: 'A 12-month journey from training toward income, combining practical skills, employer connections, and freelancing support in Syria.',
    href: 'https://www.jusoor.ngo/skills-to-work',
  },
];

const STORIES = [
  {
    title: 'Hussein Alfadawy: Computer Literacy to Employment',
    href: 'https://www.jusoor.ngo/news/hussein-alfadawy-computer-literacy-to-employment',
  },
  {
    title: 'Eman Abdulwajad: Remote Connections, Career Developments',
    href: 'https://www.jusoor.ngo/news/eman-abduljawad-remote-connections-career-developments',
  },
];

export default function CareerProgramPage() {
  const { t } = useLanguage();
  return (
    <div>
      <section className="mx-auto max-w-7xl px-5 pb-16 pt-14 md:pb-20 md:pt-20">
        <PageHead
          eyebrow={t('Jusoor · Career Development Program')}
          title={<>{t('Turning ambitions')} <em className="text-clay">{t('into achievements.')}</em></>}
        >
          <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition hover:bg-muted">
            {t('Official program page')} <ArrowUpRight className="h-4 w-4" />
          </a>
        </PageHead>

        <div className="mt-12 grid gap-8 md:grid-cols-12 md:items-stretch">
          <div className="md:col-span-7">
            <p className="max-w-2xl text-lg leading-relaxed text-foreground/75">
              {t('Syrian talent is abundant, but access to quality work can be limited. Jusoor’s Career Development Program connects young people with existing opportunities and works to create new ones.')}
            </p>
            <p className="mt-5 max-w-2xl leading-relaxed text-muted-foreground">
              {t('Through targeted tools, skills, and knowledge—including soft skills for career readiness—the program supports young people as they launch and advance their careers.')}
            </p>
          </div>
          <div className="rounded-[2rem] bg-ink p-7 text-sand md:col-span-5 md:p-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-saffron">{t('Two priorities')}</p>
            <ol className="mt-5 space-y-5">
              <li className="flex gap-4 border-b border-sand/15 pb-5">
                <span className="font-mono text-sm text-saffron">01</span>
                <span>{t('Connect talented Syrian youth with quality work opportunities.')}</span>
              </li>
              <li className="flex gap-4">
                <span className="font-mono text-sm text-saffron">02</span>
                <span>{t('Innovate and create new pathways to employment.')}</span>
              </li>
            </ol>
          </div>
        </div>
      </section>

      <section className="border-y bg-sidebar">
        <div className="mx-auto max-w-7xl px-5 py-12">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t('Program outcomes reported by Jusoor')}</p>
          <dl className="mt-7 grid gap-6 sm:grid-cols-3">
            {IMPACT.map((item) => (
              <div key={item.label} className="border-l-2 border-clay pl-5">
                <dt className="sr-only">{t(item.label)}</dt>
                <dd className="font-display text-4xl font-light tracking-tight">{item.value}</dd>
                <p aria-hidden="true" className="mt-1 text-sm text-muted-foreground">{t(item.label)}</p>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-xs text-muted-foreground">
            {t('Figures are shown as published on the')} <a className="underline underline-offset-4 hover:text-foreground" href={SOURCE_URL} target="_blank" rel="noopener noreferrer">{t('official program page')}</a>.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-24">
        <PageHead eyebrow="Our projects" title={<>{t('Different paths.')} <em className="text-clay">{t('One goal: meaningful work.')}</em></>} />
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {PROJECTS.map((project) => (
            <article key={project.number} className="flex min-h-56 flex-col rounded-[1.75rem] border bg-card p-7 transition hover:-translate-y-1 hover:shadow-md md:p-8">
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono text-xs text-clay">{project.number}</span>
                <span className="h-px flex-1 bg-border" />
              </div>
              <h2 className="mt-5 font-display text-2xl font-light">{project.title}</h2>
              <p className="mt-3 flex-1 leading-relaxed text-muted-foreground">{t(project.description)}</p>
              <a href={project.href} target="_blank" rel="noopener noreferrer"
                className="mt-6 inline-flex w-fit items-center gap-2 border-b border-clay/40 pb-1 text-sm font-medium text-clay transition hover:gap-3">
                {t('Learn more')} <ArrowUpRight className="h-4 w-4" />
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y bg-muted/60">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-16 md:grid-cols-12 md:items-center md:py-20">
          <div className="md:col-span-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t('Stories that inspire')}</p>
            <h2 className="mt-3 font-display text-3xl font-light">{t('Career journeys, in their own context.')}</h2>
          </div>
          <div className="grid gap-3 md:col-span-8 sm:grid-cols-2">
            {STORIES.map((story) => (
              <a key={story.href} href={story.href} target="_blank" rel="noopener noreferrer"
                className="group rounded-2xl border bg-card p-5 transition hover:border-clay/40 hover:shadow-sm">
                <span className="flex items-start justify-between gap-4 font-medium leading-snug">
                  {story.title}
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-clay transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
                 <span className="mt-3 block text-xs text-muted-foreground">{t('Read the story on Jusoor.ngo')}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-24">
        <div className="flex flex-col gap-7 rounded-[2rem] bg-clay p-8 text-primary-foreground md:flex-row md:items-center md:justify-between md:p-12">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] opacity-85">{t('Support career pathways')}</p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl font-light md:text-4xl">{t('Help young people turn skills into opportunity.')}</h2>
          </div>
          <a href="https://www.jusoor.ngo/donate" target="_blank" rel="noopener noreferrer"
            className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-white px-5 py-3 font-medium text-ink transition hover:-translate-y-0.5">
            {t('Donate to Jusoor')} <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
