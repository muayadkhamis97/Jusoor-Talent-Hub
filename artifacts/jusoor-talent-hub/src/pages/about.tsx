import { ArrowUpRight } from 'lucide-react';
import { Link } from 'wouter';
import { PageHead } from '@/components/bits';
import { useLanguage } from '@/lib/language';

const PROGRAMS = [
  'Refugee Education',
  'Scholarships',
  'Entrepreneurship',
  'Career Development',
];

const ABOUT_ENGLISH = 'Jusoor, meaning “bridges” in Arabic, is an international NGO with the mission of maximizing the potential of Syrian youth through education. Founded in 2011 by a group of Syrian diaspora members in the private sector, Jusoor is a unique model of humanitarian intervention known for its innovative approach, high-quality and continuously improving programs, rapid execution, and strong global partnerships. Jusoor believes in lean impact and holds itself accountable for being responsive to the realities of Syrian children and youth on the ground and in the diaspora.';

const PATHWAYS_ENGLISH = 'Since 2011, Jusoor has been bridging the opportunity gap for conflict- and displacement-affected children at each developmental stage through to their early careers. Through four key programs — Refugee Education, Scholarships, Entrepreneurship, and Career Development — Jusoor has impacted the lives of children and youth by creating diverse and meaningful educational and career pathways in the Levant, Asia, the US, and Europe. Since 2025, Jusoor has also expanded its programs to support children, youth, educators, and entrepreneurs within Syria.';

const LEGAL_ENGLISH = 'Jusoor is a non-political, non-religious organization, globally registered as a US 501(c)(3), and a charitable organization in Canada, the United Kingdom, Syria, Lebanon and Jordan.';

const ABOUT_ARABIC = 'جسور مؤسسة دولية غير حكومية تتمحور مهمتها حول تعظيم إمكانات الشباب السوري عبر التعليم. تأسست عام 2011 على يد مجموعة من أبناء الشتات السوري العاملين في القطاع الخاص، وتُمثّل جسور نموذجاً فريداً للتدخل الإنساني، تتميز بنهجها المبتكر وبرامجها الرفيعة المستوى المتطورة باستمرار، وسرعة تنفيذها، وشراكاتها العالمية المتينة. تؤمن جسور بمبدأ الأثر الفعّال المُحكم، وتلتزم بالمساءلة في استجابتها لواقع الأطفال والشباب السوريين في الداخل والمهجر على حدٍّ سواء.';

const PATHWAYS_ARABIC = 'منذ عام 2011، تعمل جسور على سد الفجوة في الفرص المتاحة للأطفال والشباب المتضررين من النزاع والتهجير في كل مرحلة من مراحل نموهم وصولاً إلى بداياتهم المهنية. من خلال أربعة برامج رئيسية — التعليم للاجئين، والمنح الدراسية، وريادة الأعمال، والتطوير الوظيفي — أحدثت جسور أثراً ملموساً في حياة الأطفال والشباب بفتح مسارات تعليمية ومهنية متنوعة وذات معنى في بلاد الشام والولايات المتحدة وأوروبا وآسيا. ومنذ عام 2025، وسّعت جسور نطاق برامجها لتشمل دعم الأطفال والشباب والمعلمين ورواد الأعمال داخل سوريا.';

const LEGAL_ARABIC = 'جسور منظمة غير سياسية وغير دينية، مسجَّلة على المستوى الدولي بوصفها منظمة 501(c)(3) في الولايات المتحدة، ومنظمة خيرية في كندا والمملكة المتحدة وسوريا ولبنان والأردن.';

export default function AboutPage() {
  const { language } = useLanguage();
  return (
    <div>
      {language === 'en' && (
        <>
      <section className="mx-auto max-w-7xl px-5 pb-16 pt-14 md:pb-20 md:pt-20">
        <PageHead
          eyebrow="About Jusoor"
          title={<>Bridging the <em className="text-clay">Opportunity Gap</em></>}
        />
        <div className="mt-12 grid gap-8 md:grid-cols-[minmax(0,1fr)_18rem] md:items-start">
          <div className="max-w-3xl">
            <p className="text-lg leading-relaxed text-foreground/80">{ABOUT_ENGLISH}</p>
            <p className="mt-6 leading-relaxed text-muted-foreground">{PATHWAYS_ENGLISH}</p>
          </div>
          <aside className="rounded-[2rem] bg-ink p-7 text-sand md:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-saffron">Founded</p>
            <p className="mt-3 font-display text-6xl font-light">2011</p>
            <p className="mt-3 leading-relaxed text-sand/75">By a group of Syrian diaspora members in the private sector.</p>
          </aside>
        </div>
      </section>

      <section className="border-y bg-sidebar">
        <div className="mx-auto max-w-7xl px-5 py-16 md:py-20">
          <PageHead
            eyebrow="Four key programs"
            title={<>Meaningful pathways from childhood <em className="text-clay">to early careers.</em></>}
          />
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PROGRAMS.map((program, index) => (
              <div key={program} data-testid={`card-about-program-${index + 1}`} className="rounded-2xl border bg-card p-5">
                <p className="font-mono text-xs text-clay">0{index + 1}</p>
                <h3 className="mt-4 text-xl leading-snug">{program}</h3>
                {program === 'Career Development' && (
                  <Link href="/career-development-program" data-testid="link-about-career-program" className="mt-5 inline-flex items-center gap-2 text-sm text-clay underline underline-offset-4">
                    Explore the program <ArrowUpRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            ))}
          </div>
          <p className="mt-8 max-w-3xl text-sm leading-relaxed text-muted-foreground">{LEGAL_ENGLISH}</p>
        </div>
      </section>
        </>
      )}

      {language === 'ar' && (
      <section lang="ar" dir="rtl" className="border-b">
        <div className="mx-auto max-w-7xl px-5 py-16 md:py-20">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">عن جسور</p>
          <h2 className="mt-4 max-w-3xl font-display text-4xl font-light leading-tight md:text-5xl">جسور — تعظيم إمكانات الشباب السوري عبر التعليم</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-[minmax(0,1fr)_18rem] md:items-start">
            <div className="max-w-3xl">
              <p className="text-lg leading-loose text-foreground/80">{ABOUT_ARABIC}</p>
              <p className="mt-6 leading-loose text-muted-foreground">{PATHWAYS_ARABIC}</p>
            </div>
            <aside className="rounded-[2rem] bg-ink p-7 text-sand md:p-8">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-saffron">تأسست عام</p>
              <p className="mt-3 font-display text-6xl font-light" dir="ltr">2011</p>
              <p className="mt-3 leading-loose text-sand/75">{LEGAL_ARABIC}</p>
            </aside>
          </div>
        </div>
      </section>
      )}
    </div>
  );
}
