/** December 2026 editorial review. Dates are published schedules, not live seat counts.
 * All costs are in RMB and are from the linked official notices unless explicitly illustrative.
 */
import type { Locale } from '../i18n-translations';
import type { Guide, GuideBlock, GuideSection, LocalizedGuide } from './types';
import type { GuideCard } from './hub-types';

export const REVIEWED = '2026-12-27' as const;
const OFFICIAL = {
  cust: 'https://sie.cust.edu.cn/docs/2026-11/0f2b1a9df4f34e7ab0305b4ed01f3028.pdf',
  haut: 'https://sie.haut.edu.cn/info/1189/21486.htm',
  jxBachelor: 'https://sie.jxust.edu.cn/sqzn/bkzs.htm',
  jxMaster: 'https://sie.jxust.edu.cn/sqzn/sbszs.htm',
  cumt: 'https://sac.cumt.edu.cn/en/info/1006/1322.htm',
  bit: 'https://isc.bit.edu.cn/docs/2026-11/f26f1e8da0714cc884eb96658dd57357.pdf',
  hit: 'https://studyathit.hit.edu.cn/LongwtermChineseLanguageProgram/list.htm',
  jiangnan: 'https://renwen.jiangnan.edu.cn/info/1036/4997.htm',
  jiangnanHousing: 'https://studyabroad.jiangnan.edu.cn/zs/zsQ_A1/zs1.htm',
  zjut: 'https://www.gjxy.zjut.edu.cn/index.php/en/prospectivestudents/language',
  clec: 'https://pmplatform.chinese.cn/tmp/2026/2/6/94005b2e-f2e9-438e-85e7-12212f0e9968.pdf',
  cup: 'https://www.cup.edu.cn/overseas/admission/xm/bksq/index.htm',
  heu: 'https://heucice.hrbeu.edu.cn/info/1072/3246.htm',
  sjtu: 'https://en.sjtu.edu.cn/study-sjtu/prospective/degree-programs/267',
  xjtu: 'https://sie.xjtu.edu.cn/en/info/1225/3284.htm',
  csca: 'https://csca.cn/home',
  cscaIntro: 'https://csca.cn/about/examintro',
  hec: 'https://www.hec.gov.pk/english/HECAnnouncements/Pages/CGS.aspx',
  campusChina: 'https://www.campuschina.org/',
  hustEn: 'https://iso.hust.edu.cn/info/1194/5126.htm',
  hustZh: 'https://iso.hust.edu.cn/info/1194/5203.htm',
  xjtuFoundation: 'https://sie.xjtu.edu.cn/en/info/1165/3212.htm',
  nwpuFoundation: 'https://studyat.nwpu.edu.cn/info/1094/10681.htm',
  hustBachelor: 'https://iso.hust.edu.cn/__local/5/16/F2/6ACD5E8D2ABB01BFC4639CD6A23_BDDED0D3_17DFA4.pdf#page=1',
  uibe: 'https://sie.uibe.edu.cn/en/AppEnr/ScAp/ChiGovSch/06a864b901db4ed6ae6ee1470734495f.htm',
  zju: 'https://iczu.zju.edu.cn/admissionsen/2026/1110/c95571a3225398/page.htm',
  shou: 'https://ieo.shou.edu.cn/2026/1105/c18223a357154/page.htm',
  xmu: 'https://admissions.xmu.edu.cn/info/1061/3880.htm',
  xjtuScholarship: 'https://sie.xjtu.edu.cn/en/info/1404/3321.htm',
  ustb: 'https://iscen.ustb.edu.cn/Notices/3c5896f78ff947a7b600e39a21a863ec.htm',
} as const;

const p = (text: string): GuideBlock => ({ type: 'p', text });
const ul = (...items: string[]): GuideBlock => ({ type: 'ul', items });
const note = (text: string): GuideBlock => ({ type: 'callout', tone: 'warning', text });
const links = (...items: [string, string][]): GuideBlock => ({ type: 'links', items: items.map(([label, href]) => ({ label, href })) });
const table = (caption: string, columns: string[], rows: string[][], cellLinks: Record<string, string>): GuideBlock => ({ type: 'table', caption, columns, rows, cellLinks });
const section = (id: string, h2: string, intro: string, ...blocks: GuideBlock[]): GuideSection => ({ id, h2, intro, blocks });
const faq = (q: string, a: string) => ({ q, a });
const steps = (...items: [string, string][]) => items.map(([name, text]) => ({ name, text }));
const related = (...items: [string, string, string][]) => items.map(([href, label, description]) => ({ href, label, description }));
const base = (slug: string, locale: Locale, g: Omit<Guide, 'slug' | 'updatedAt' | 'eyebrow' | 'ctaApplyLabel' | 'ctaContactLabel'>): Guide => ({
  ...g, slug, updatedAt: REVIEWED, eyebrow: locale === 'zh' ? 'SICA 招生指南 · 2027' : 'SICA ADMISSIONS GUIDE · 2027',
  ctaApplyLabel: locale === 'zh' ? '预约免费咨询' : 'Book a free consultation', ctaContactLabel: locale === 'zh' ? '联系顾问' : 'Talk to a counselor',
});

export const phaseOneSlugs = ['march-2027-intake-china', 'september-2027-intake-china', 'affordable-chinese-language-programs-china', 'foundation-vs-direct-bachelor-china', 'full-vs-partial-scholarships-china'] as const;
export type PhaseOneSlug = typeof phaseOneSlugs[number];

const march: LocalizedGuide = {
  en: base(phaseOneSlugs[0], 'en', {
    title: 'March 2027 Intake in China: Universities, Deadlines and Costs',
    seoTitle: 'March 2027 Intake in China: Application Deadlines | SICA',
    description: 'Compare published March 2027 Chinese university deadlines for direct degrees, foundation and language study, with costs and official notices.',
    subtitle: 'Start in spring if your academic and language documents are ready. See the official deadlines, tuition and separate scholarship conditions before applying.',
    stats: [{value:'6',label:'Official university notices'}, {value:'March 2027',label:'Spring entry'}, {value:'RMB 6,000',label:'Example semester tuition'}],
    quickAnswer: 'Selected universities publish schedules for March 2027 direct degree, pre-university and language study. As reviewed on 27 December 2026, the deadlines below had not passed, but seats and scholarship quotas are not live availability. Confirm the specific program and deadline with the university; if the route has closed, consider September.',
    keyTakeaways: ['Direct degree admission is less common than September and differs from foundation entry.', 'Some notices require submission before a stated date, not on that date.', 'Scholarship deadlines can be earlier than admission deadlines.', 'A foundation or language course does not guarantee a later degree.', 'Check bachelor CSCA subjects and score deadline before paying.'],
    sections: [
      section('published-deadlines','Which universities published March 2027 schedules?','Official notices reviewed 27 December 2026. These are published deadlines, not confirmed remaining capacity. Tuition excludes other charges unless noted.',
        table('Spring 2027 application examples', ['University / program','Deadline','Published tuition','Funding / notes','Official notice'], [
          ['Changchun University of Science and Technology — English master’s','30 Dec 2026','22,000/year','MBA, mechanical, computer application, information & communication; 2 years; conditional tuition scholarship','CUST notice'],
          ['Henan University of Technology — Chinese language','31 Dec 2026','10,000/year incl. shared dorm','Registration 400 + insurance 800; 30 places in notice; no scholarship stated','HAUT notice'],
          ['Jiangxi University of Science and Technology — bachelor’s / master’s','Before 1 Jan 2027','Bachelor 14,000–16,000/year; master 20,000/year','Direct degree route; confirm major availability and CSCA','JXUST undergraduate notice'],
          ['China University of Mining and Technology — Chinese language','4 Jan 2027','6,000/semester','Twin dorm 1,500; application 400; insurance 415; books about 300','CUMT notice'],
          ['BIT Zhuhai — pre-university / Chinese language','9 Jan 2027','15,000 / 10,000 per semester','Pre-university 50% competitive tuition award separate deadline 1 Jan','BIT Zhuhai notice'],
          ['Harbin Institute of Technology — 16-week Chinese language','15 Jan 2027','7,300/semester','Application + insurance 1,000; dorm 800–1,000/month, subject to availability','HIT notice'],
        ], {'CUST notice':OFFICIAL.cust,'HAUT notice':OFFICIAL.haut,'CUMT notice':OFFICIAL.cumt,'BIT Zhuhai notice':OFFICIAL.bit,'HIT notice':OFFICIAL.hit,'JXUST undergraduate notice':OFFICIAL.jxBachelor}),
        links(['JXUST official undergraduate admissions',OFFICIAL.jxBachelor],['JXUST official graduate admissions',OFFICIAL.jxMaster]),
        note('Do not wait for 1 January when the notice says before 1 January. A published deadline does not establish that the program still has places. Recheck before every application.')),
      section('degree-or-foundation','Can I start a bachelor’s or master’s in March?','Yes for selected published programs, not every university or major.',
        p('The JXUST undergraduate notice lists English-medium materials science and engineering, electrical engineering and automation, chemical engineering and technology, computer science and technology, civil engineering, and international economy and trade. Its graduate notice lists selected engineering and business fields. Confirm the specific March offering, language evidence and entrance assessments rather than assuming all listed majors start in spring.'),
        p('CUST’s spring graduate notice gives a two-year English-taught master’s route with a year-one 50% tuition award subject to the stated merit conditions and quota; the year-two tuition waiver has academic, attendance and conduct conditions. The notice does not offer a universally fully funded spring award.'),
        links(['Compare with September application timeline','/september-2027-intake-china'],['Foundation versus direct bachelor’s','/foundation-vs-direct-bachelor-china'],['Browse the SICA program catalog','/programs'])),
      section('eligibility','What documents and eligibility should I check?','Ask the target school for its current program-specific checklist.',
        ul('Valid passport and diploma or accepted graduation evidence, plus clear transcripts and translations as required.','Language proof for the actual teaching medium. A Chinese language course may admit beginners; an English degree may have formal test requirements.','Bachelor applicants: confirm CSCA subjects, result timing and any school-specific exceptions; do not assume spring is exempt.','Prepare financial, medical and non-criminal-record documentation where requested, plus graduate references and research plan where applicable.'),
        links(['Official CSCA calendar',OFFICIAL.csca],['Admission requirements guide','/china-university-admission-requirements'])),
      section('budget','What is the real first-semester cost?','Use the published tuition as only one line of the budget.',
        p('CUMT’s listed one-semester charges are approximately RMB 8,615 (6,000 + 1,500 + 400 + 415 + about 300), before meals, travel and personal expenses. HAUT’s annual package is 11,200 including the stated registration and insurance, before personal expenses. The cheapest tuition does not always produce the cheapest total.'),
        ul('Ask whether the dorm is guaranteed, shared or optional.','Confirm application fee, insurance, books, visa/residence formalities, medical checks, travel and emergency cash.','Read award and refund terms before paying; a bank-balance statement is financial evidence, not an extra fee.'),
        links(['CUMT catalog profile','/universities/china-university-of-mining-and-technology'],['HIT catalog profile','/universities/harbin-institute-of-technology'],['Compare language program costs','/affordable-chinese-language-programs-china'])),
      section('next-steps','What if I miss the spring deadline?','Do not rely on a verbal extension or an unofficial payment request.',
        p('Ask the admissions office whether it is accepting late applications in writing. If not, shortlist the September intake, prepare your language and CSCA results early, and check different scholarship deadlines. A language or foundation program is an alternative only if its goals, costs and progression conditions suit you.')),
    ],
    faqs:[faq('Is March intake open for every degree?','No. Only selected institutions and programs list spring entry. Confirm the major and availability in writing.'),faq('Can I get a full scholarship in March?','Funding depends on a specific award and intake. Do not assume CSC is available for spring; review the official current notice.'),faq('Is CSCA required for March bachelor’s?','Check the target university’s actual undergraduate requirements and score deadline; spring itself is not a waiver.'),faq('Can I apply after a deadline?','Only if the admissions authority confirms an extension or late application option.'),faq('Can language or foundation study guarantee my bachelor’s admission?','No. Progression is subject to the programme’s criteria and university admission decision.')],
    howToSteps: steps(['Choose your intended route','Degree, language or foundation.'],['Check official timing','Confirm major, deadline, seat availability and scholarship terms.'],['Prepare your file','Match academic and language documents and any required exams.'],['Calculate full cost','Include non-tuition charges and living expenses.'],['Submit and await notice','Apply through the official channel and plan travel only once admissions and visa documents are ready.']),
    ctaTitle:'Find your March 2027 study options',ctaSubtitle:'Bring your academic background, preferred major, budget and intended intake to a free consultation. SICA can help check which options fit; the university decides admission.',
    related:related(['/september-2027-intake-china','September 2027 intake','Plan a backup or regular autumn application.'],['/affordable-chinese-language-programs-china','Affordable Chinese language programs','Compare semester and annual fees.'],['/full-vs-partial-scholarships-china','Full vs partial scholarships','Understand funding and uncovered expenses.']),
  }),
  zh: base(phaseOneSlugs[0], 'zh', {
    title:'2027 年 3 月中国大学春季入学：截止日期与费用',seoTitle:'2027 年 3 月中国春季入学指南 | SICA',description:'比较 2027 年春季本科、硕士、预科及汉语项目的官方截止日期、学费和资助条件。',subtitle:'先核对目标专业、申请截止日、语言证明和总预算，再决定是否选择春季入学。',stats:[{value:'6',label:'官方院校通知'},{value:'2027 年 3 月',label:'春季入学'},{value:'6,000 元',label:'学期学费示例'}],
    quickAnswer:'截至 2026 年 12 月 27 日，部分中国大学公布了 2027 年春季学位、预科和汉语项目申请安排。下表截止日在核查时尚未届满，但不代表仍有名额。以目标院校、具体专业及最新正式通知为准。',
    keyTakeaways:['直接学位项目与预科、语言项目不同。','“某日前”不等于当日截止。','奖学金截止日可能更早。','预科不保证直接获得学位录取。','本科申请应核对 CSCA 科目及出分期限。'],
    sections:[
      section('published-deadlines','哪些大学公布了春季申请安排？','核查日：2026 年 12 月 27 日。费用均为人民币，除特别说明外不含其他支出。',
        table('2027 春季项目示例',['院校与项目','截止','公布学费','备注','官方通知'],[
          ['长春理工大学英语硕士','2026-12-30','22,000/年','2 年；部分硕士有条件学费奖学金','长春理工通知'],
          ['河南工业大学汉语','2026-12-31','10,000/学年含合住宿舍','注册费 400、保险 800；限额 30','河南工大通知'],
          ['江西理工大学本科／硕士','2027-01-01 前','本科 14,000–16,000/年；硕士 20,000/年','具体专业及 CSCA 需确认','江西理工招生'],
          ['中国矿业大学汉语','2027-01-04','6,000/学期','住宿 1,500、申请 400、保险 415、教材约 300','中国矿大通知'],
          ['北京理工大学珠海预科／汉语','2027-01-09','15,000／10,000/学期','预科 50% 学费奖学金竞争性申请，1 月 1 日截止','北理珠海通知'],
          ['哈尔滨工业大学汉语','2027-01-15','7,300/学期','申请与保险共 1,000；宿舍 800–1,000/月','哈工大通知'],
        ],{'长春理工通知':OFFICIAL.cust,'河南工大通知':OFFICIAL.haut,'中国矿大通知':OFFICIAL.cumt,'北理珠海通知':OFFICIAL.bit,'哈工大通知':OFFICIAL.hit,'江西理工招生':OFFICIAL.jxBachelor}),
        links(['江西理工本科招生',OFFICIAL.jxBachelor],['江西理工研究生招生',OFFICIAL.jxMaster]),note('名额可能提前满额；请勿将公布日期理解为实时可申请名额。')),
      section('degree-or-foundation','3 月能直接入读本科或硕士吗？','仅部分院校和专业公布春季直接学位招生。',
        p('江西理工本科指南列出材料、电气、化工、计算机、土木、国际经济与贸易等英语授课专业，须确认实际春季开放的专业及考试要求。长春理工公布若干英语硕士及有条件学费减免；不是普遍全额奖学金。'),
        links(['9 月入学规划','/september-2027-intake-china'],['预科与直接本科比较','/foundation-vs-direct-bachelor-china'],['查看专业目录','/programs'])),
      section('eligibility','需要准备什么材料？','按目标院校当期通知办理。',
        ul('有效护照、学历证明或认可的预计毕业证明、成绩单及所需翻译。','核对应试成绩、授课语言、CSCA 科目及成绩提交期限。','按要求准备资金、体检、无犯罪记录及研究生计划与推荐信。'),
        links(['CSCA 官方日程',OFFICIAL.csca],['入学要求','/china-university-admission-requirements'])),
      section('budget','学期总预算是多少？','不能只比较学费。',p('矿大公布费用合计约 8,615 元，河南工大含注册和保险为 11,200 元/学年；均不含个人生活、旅行等费用。确认住宿名额、签证体检、教材、退款和资助条件。'),links(['哈工大院校目录','/universities/harbin-institute-of-technology'],['汉语课程费用比较','/affordable-chinese-language-programs-china'])),
      section('next-steps','错过春季截止怎么办？','向招生办公室确认是否书面允许延期；如无，建议规划秋季入学，按要求尽早准备成绩与资助申请。',p('勿向非官方收款方支付费用，也不要误以为语言或预科结束后自动获得学位录取。')),
    ],faqs:[faq('所有学位都有春季入学吗？','没有，仅以学校具体专业通知为准。'),faq('春季有全额奖学金吗？','须查看当期具体资助政策，不能保证。'),faq('春季本科一定不考 CSCA 吗？','不是，须核对目标专业与学校要求。'),faq('截止后能否申请？','仅在招生方确认延期时。'),faq('预科可以保录吗？','不能自动保证，须符合后续录取条件。')],
    howToSteps:steps(['确定方向','选择学位、语言或预科。'],['核对时间','检查截止日期、名额及奖学金。'],['准备材料','核对学历、语言及考试要求。'],['计算预算','包括非学费及生活开支。'],['提交申请','通过官方渠道等待正式通知。']),
    ctaTitle:'规划你的春季入学',ctaSubtitle:'提供目标专业、学历、预算和入学季，预约免费咨询，核对适合你的选择。',related:related(['/september-2027-intake-china','9 月入学','规划秋季申请。'],['/affordable-chinese-language-programs-china','汉语项目','比较费用。'],['/full-vs-partial-scholarships-china','全额与部分奖学金','了解资助与自付成本。']),
  }),
};

const september: LocalizedGuide = {
  en: base(phaseOneSlugs[1], 'en', {
    title:'September 2027 Intake in China: Complete Application Timeline',
    seoTitle:'September 2027 Intake in China: Application Timeline | SICA',
    description:'Plan September 2027 admission month by month, with official deadlines, CSCA dates, documents, scholarship routes and costs.',
    subtitle:'Reverse-plan from your earliest scholarship or admission deadline. Build a file for your intended degree, language and budget, rather than waiting until summer.',
    stats:[{value:'2027/28',label:'Academic year'},{value:'Jan 23–24',label:'Next published CSCA sitting'},{value:'Dec–Sep',label:'Suggested planning window'}],
    quickAnswer:'Start preparing now for September 2027. University and scholarship deadlines are separate; some close in December or January, while selected self-funded programs close in May or June. There is no single national deadline. Check the exact program prospectus and allow time to receive required exam scores.',
    keyTakeaways:['Check admission and scholarship deadlines separately.','Book the CSCA early for an undergraduate route that requires it.','Choose degree, teaching language and realistic annual budget before applying.','A pre-admission or nomination letter is not a final award.','Do not book non-refundable travel without formal admission and visa arrangements.'],
    sections:[
      section('timeline','What should I do each month?','This is a recommended planning calendar, not a universal admissions schedule.',
        table('September 2027 preparation roadmap',['When','Priority','What to complete'],[
          ['December 2026 – January 2027','Shortlist and prepare','Check early scholarships; request transcripts, expected graduation evidence, translations and graduate references; book tests.'],
          ['February','Submit scholarship files','Apply to routes whose notices are still open; respond to additional documents and interview requests.'],
          ['March','Compare university awards','Confirm provincial and university awards and submit before local deadlines.'],
          ['April – May','Secure backup options','Submit remaining eligible self-funded or scholarship applications; retake required tests where timing permits.'],
          ['June – July','Obtain official documents','Supply final graduation evidence, confirm admission and funding, accommodation, and official visa paperwork.'],
          ['August – September','Travel and register','Follow current visa instructions and the registration date on your admission notice.']
        ],{}),note('An application deadline may fall before graduation or before the next test result is available. Ask which documents may be supplied later rather than assuming an extension.')),
      section('deadlines','Which 2027 deadlines have universities published?','Examples from official guides reviewed 27 December. Scholarship categories and university rounds have different cutoffs.',
        table('Selected autumn degree examples',['University / route','Published deadline','Published tuition and fees','Official notice'],[
          ['China University of Petroleum (Beijing) bachelor','15 Jun 2027','25,000/year; application 400; dorm 800–1,500/month; insurance 800/year','CUP admission'],
          ['Harbin Engineering University bachelor','15 Jan / 28 Feb / 31 Mar / 15 May / 15 Jun (round ends)','Chinese 16,000–17,000/year; English 22,000; application 400; dorm 400/month','HEU admission'],
          ['Shanghai Jiao Tong University graduate','CSC university 15 Feb; Shanghai Govt/SJTU 31 Mar; self-funded 31 May','Application 800; tuition per program','SJTU graduate'],
          ['Xi’an Jiaotong University graduate','Scholarship 31 Mar 17:00; self-funded 15 May 17:00 (China time)','English STEM example: master 39,000; PhD 44,000/year; application 800/500','XJTU graduate']
        ],{'CUP admission':OFFICIAL.cup,'HEU admission':OFFICIAL.heu,'SJTU graduate':OFFICIAL.sjtu,'XJTU graduate':OFFICIAL.xjtu}),
        links(['CUP Beijing catalog','/universities/china-university-of-petroleum-beijing'],['Harbin Engineering catalog','/universities/harbin-engineering-university'],['SJTU catalog','/universities/shanghai-jiao-tong-university'],['Xi’an Jiaotong catalog','/universities/xian-jiaotong-university'])),
      section('csca','When should a bachelor’s applicant take CSCA?','Use official exam dates and your program’s own required subject combination.',
        p('The published calendar lists 23–24 January 2027 (registration 30 December 15:00 to 6 January 23:59 China time), 13–14 March, 24–25 April and 26–27 June. Check subsequent registration windows on the official site. The published result timeframe is within 10 working days; a June sitting cannot meet a 15 June application deadline.'),
        p('The CUP Beijing bachelor’s notice requires mathematics and STEM subject combinations specified for the major; English-language evidence is separate. Graduate applicants should check their university’s own entrance requirements rather than assuming an undergraduate exam applies.'),
        links(['CSCA official calendar',OFFICIAL.csca],['Official examination introduction',OFFICIAL.cscaIntro],['SICA CSCA registration guide','/csca-exam-registration'])),
      section('scholarship-routes','How do I apply for scholarships on time?','Check the specific award rather than assuming all funding follows the regular application deadline.',
        ul('Type A: follow the designated receiving authority in your country and any separate CSC portal instructions. For example, Pakistan HEC 2027/28 lists a 5 January 2027, 4 PM Pakistan time cutoff for its nomination route.','Type B: use the university’s official call, its own application system and CSC instructions. Many published graduate calls are degree-specific.','Provincial and university funding: read coverage, required documents, eligibility, renewal and whether a separate application is necessary.'),
        links(['Campus China official portal',OFFICIAL.campusChina],['Pakistan HEC notice',OFFICIAL.hec],['Compare full and partial funding','/full-vs-partial-scholarships-china'])),
      section('documents','What documents should I prepare?','University and award checklists differ. Gather core documents without assuming every program needs every item.',
        ul('Passport, highest completed qualification or accepted expected-graduation proof, transcripts and required translations.','Language results and required undergraduate CSCA scores, or evidence the specific university accepts.','Academic study plan; for research degrees, proposal, references, and supervisor acceptance when specified.','Financial evidence, physical examination, background certificate, portfolio or guardian documents when required.'),
        p('Check the validity period of supporting documents and use the same personal details in both university and funding applications. Save submission receipts and respond to requests before their deadlines.')),
    ], faqs:[faq('What is the September 2027 deadline?','There is no universal deadline. It depends on the university, program and scholarship route.'),faq('Can I apply before graduation?','Some universities accept official expected-graduation evidence, but some scholarship routes require a completed qualification before their cutoff.'),faq('Can I apply in July?','Only if the institution officially lists a later intake deadline or written extension.'),faq('Do master’s applicants take CSCA?','CSCA is for undergraduate admissions; check any separate exams or graduate requirements for your specific program.'),faq('Can I apply without IELTS?','Only if the program explicitly accepts an alternative proof or waiver; check its current notice.')],
    howToSteps:steps(['Choose degree and major','Compare available programs and their teaching languages.'],['Identify deadlines','Record scholarship, admission, test and document cutoffs.'],['Prepare evidence','Collect official documents and complete required exams.'],['Apply before deadlines','Use each required official system and save receipts.'],['Confirm the offer','Check funding, total fees and official visa documents before travelling.']),
    ctaTitle:'Build your September application plan',ctaSubtitle:'Tell us your intended degree, major, qualifications, language results and budget. A free consultation can help you compare deadlines and options.',
    related:related(['/march-2027-intake-china','March intake','Explore published spring alternatives.'],['/full-vs-partial-scholarships-china','Full vs partial funding','Estimate actual costs.'],['/csca-exam','CSCA guide','Understand the undergraduate exam.']),
  }),
  zh:base(phaseOneSlugs[1],'zh',{
    title:'2027 年 9 月中国大学入学：完整申请时间线',seoTitle:'2027 年 9 月中国大学申请时间线 | SICA',description:'从 2026 年 12 月开始规划 2027 年秋季入学，核对官方截止日、CSCA、材料与奖学金。',subtitle:'从最早的奖学金或录取截止日倒推准备时间。',stats:[{value:'2027/28',label:'学年'},{value:'1 月 23–24 日',label:'CSCA 公布场次'},{value:'12 月至 9 月',label:'规划周期'}],quickAnswer:'2027 年秋季申请应尽早准备。没有全国统一截止日；奖学金和自费录取经常有不同截止日。核对院校、专业、奖学金与考试时间。',keyTakeaways:['奖学金与录取时间分开核对。','本科按专业准备 CSCA。','明确学历、专业、授课语言及预算。','预录取不是正式奖学金。','正式录取及签证安排确认后再订行程。'],
    sections:[
      section('timeline','每个月要准备什么？','建议时间表，并非所有学校统一规定。',table('2027 秋季准备计划',['时间','任务'],[['2026 年 12 月–2027 年 1 月','选校、核对早期奖学金、准备材料及考试'],['2 月','提交仍开放的奖学金项目及补件'],['3 月','比较地方及校级资助，按时提交'],['4–5 月','准备备选自费或奖学金方案及必要考试'],['6–7 月','补交正式学历材料，确认录取、资助及住宿'],['8–9 月','按通知办理签证、旅行和注册']],{})),
      section('deadlines','有哪些已公布的截止日期？','2026 年 12 月 27 日官方通知核查示例。',table('学位项目示例',['学校','截止','费用示例','官方来源'],[['中国石油大学（北京）本科','6 月 15 日','25,000 元/年，申请 400','中石大通知'],['哈尔滨工程大学本科','1/15、2/28、3/31、5/15、6/15 各轮','中文 16,000–17,000，英语 22,000/年','哈工程通知'],['上海交通大学研究生','CSC 校渠道 2/15；校／市奖 3/31；自费 5/31','申请 800，学费按专业','上交通知'],['西安交通大学研究生','奖学金 3/31 17:00；自费 5/15 17:00（北京时间）','英语理工科硕士 39,000、博士 44,000/年示例','西交通知']],{'中石大通知':OFFICIAL.cup,'哈工程通知':OFFICIAL.heu,'上交通知':OFFICIAL.sjtu,'西交通知':OFFICIAL.xjtu}),links(['哈工程院校目录','/universities/harbin-engineering-university'],['西交院校目录','/universities/xian-jiaotong-university'])),
      section('csca','本科 CSCA 何时参加？','核对目标专业科目要求及出分日期。',p('2027 年公布场次为 1 月 23–24 日、3 月 13–14 日、4 月 24–25 日、6 月 26–27 日。1 月场次报名时间为 12 月 30 日 15:00 至 1 月 6 日 23:59（北京时间）；成绩通常在公布的十个工作日内发布。6 月底场次无法满足 6 月 15 日截止要求。'),links(['官方考试日程',OFFICIAL.csca],['官方考试介绍',OFFICIAL.cscaIntro])),
      section('scholarship-routes','奖学金如何安排？','按具体渠道通知，而非自费录取截止日。',ul('Type A 按本国受理单位与 CSC 要求办理。巴基斯坦 HEC 公布 1 月 5 日当地时间 16:00 截止。','Type B 按学校官方通知及 CSC 系统要求提交，注意学历层次。','省市及校级奖学金另行核对覆盖范围、续评、申请方式。'),links(['CSC 官方平台',OFFICIAL.campusChina],['HEC 通知',OFFICIAL.hec],['资助比较','/full-vs-partial-scholarships-china'])),
      section('documents','申请材料有哪些？','以目标院校清单为准。',ul('护照、最高学历或认可的预计毕业证明、成绩单、翻译。','语言证明、必要的本科 CSCA 成绩。','研究计划、推荐信、导师接收函（如要求）。','按要求准备资金证明、体检、无犯罪记录及其他材料。')),
    ],faqs:[faq('全国统一截止日是哪天？','没有；根据院校、专业及奖学金。'),faq('未毕业可以申请吗？','部分学校接受预计毕业证明；具体资助渠道可能不同。'),faq('7 月还可以申请吗？','仅在学校明确公布开放日期或书面延期时。'),faq('硕士考 CSCA 吗？','CSCA 面向本科，研究生考试另按院校要求。'),faq('没有 IELTS 可以吗？','仅在学校明确接受其他证明或豁免时。')],
    howToSteps:steps(['明确学历层次及专业','比较专业与授课语言。'],['记录截止日','分别核对各渠道。'],['准备文件考试','按官方清单。'],['按时提交','保留回执。'],['确认录取','核对资助、费用及签证文件。']),ctaTitle:'规划 2027 年秋季入学',ctaSubtitle:'提供目标专业、学历、语言成绩及预算，预约免费咨询。',related:related(['/march-2027-intake-china','春季入学','查看春季选择。'],['/full-vs-partial-scholarships-china','奖学金比较','计算自付费用。'],['/csca-exam','CSCA 指南','了解本科考试。'])
  }),
};

const language: LocalizedGuide = {
  en:base(phaseOneSlugs[2],'en',{
    title:'Affordable Chinese Language Programs in China (2027): Tuition and Total Costs',seoTitle:'Affordable Chinese Language Programs in China 2027 | SICA',description:'Compare official 2027 Chinese language course tuition, dormitory costs, fees, admission deadlines and scholarship conditions.',subtitle:'Compare the real cost of a semester or academic year, including housing, insurance and application fees. Choose the level and duration that match your goals.',stats:[{value:'6',label:'Published program examples'},{value:'6,000',label:'Example RMB semester tuition'},{value:'11,200',label:'Example annual fee package'}],
    quickAnswer:'Published 2027 Chinese language course tuition can start at RMB 6,000 per semester in the examples below. An annual Henan University of Technology package lists RMB 11,200 including shared housing, registration and insurance. Compare the full budget rather than headline tuition. These figures were reviewed on 27 December 2026, not live availability.',
    keyTakeaways:['Language courses are non-degree study.','Some accept complete beginners; placement and age rules vary.','A low tuition fee does not include all living expenses.','Scholarships have separate eligibility, competition and deadlines.','Verify accommodation and refund terms before paying.'],
    sections:[
      section('cost-comparison','Which 2027 language programs are affordable?','Official published costs as of 27 December 2026, in RMB. No seat or dorm availability is guaranteed.',
        table('Semester and year language program examples',['University','Tuition / duration','Other published fees','Deadline','Official notice'],[
          ['China University of Mining and Technology (Xuzhou)','6,000 / semester','1,500 twin dorm + 400 application + 415 insurance + ~300 books','4 Jan 2027','CUMT notice'],
          ['Changchun University of Science and Technology','6,000 / semester; 12,000 / year','3,000/6,000 double dorm; app 400; annual insurance 800','30 Dec 2026','CUST notice'],
          ['Henan University of Technology (Zhengzhou)','10,000 / year incl. four-bed dorm','400 registration + 800 insurance','31 Dec 2026; may close early','HAUT notice'],
          ['Jiangnan University (Wuxi)','7,000 / semester; 14,000 / year','400 application + 400 insurance/semester; independent housing','8 Jan 2027','Jiangnan notice'],
          ['Harbin Institute of Technology','7,300 / semester; 14,600 / year','500 application; insurance 500/semester; dorm 800–1,000/month','15 Jan spring; 15 Jul fall','HIT notice'],
          ['Zhejiang University of Technology (Hangzhou)','9,000 / spring semester','400 registration + 500 insurance; triple dorm 600/month/person if available','15 Jan 2027; may close early','ZJUT notice']
        ],{'CUMT notice':OFFICIAL.cumt,'CUST notice':OFFICIAL.cust,'HAUT notice':OFFICIAL.haut,'Jiangnan notice':OFFICIAL.jiangnan,'HIT notice':OFFICIAL.hit,'ZJUT notice':OFFICIAL.zjut}),
        links(['Jiangnan official housing FAQ',OFFICIAL.jiangnanHousing]),note('Compare intake and duration carefully. Dates in the table are published admission deadlines, not scholarship deadlines. The university may stop applications when its quota fills.')),
      section('total-budget','How much should I budget beyond tuition?','Make a full spreadsheet of one-time and recurring expenses.',
        p('CUMT’s published charges total about 8,615 (6,000 + 1,500 + 400 + 415 + 300). HAUT’s annual package totals 11,200. Jiangnan’s published subtotal before books and independently arranged housing is 7,800 for a semester or 15,200 for a year. ZJUT’s first-semester published tuition, registration and insurance total 9,900 before housing.'),
        ul('Add food, transport, utilities, books, travel, visa/residence and medical charges.','Check whether application fees are non-refundable and whether a deposit is later credited to tuition.','Financial proof such as a bank balance is not itself a tuition payment.','Reserve cash for settling in, housing deposits and emergencies.')),
      section('scholarships','Are there scholarships for Chinese language courses?','Yes, competitive language-study awards exist, but self-funded program listings are not scholarship promises.',
        p('The International Chinese Language Teachers Scholarship can fund eligible language-teaching-related study with tuition, accommodation, insurance and a living allowance where the awarded category provides them. The official 2026 guide lists 31 October 2026 as the March 2027 applicant cutoff; that window has already passed. Future deadlines must be checked in newly published notices.'),
        links(['Official scholarship guidance',OFFICIAL.clec],['Compare scholarship coverage','/full-vs-partial-scholarships-china'])),
      section('eligibility','Can a beginner apply, and how long does study take?','Admission levels, age limits, placement tests and education requirements vary.',
        p('CUMT lists beginner and an intermediate track with HSK evidence; its notice requires a high-school qualification and an age limit below 30. HIT lists 16-week programs and ages 16–40; younger applicants may need guardianship arrangements. Jiangnan accepts multiple proficiency levels and lists usual ages 18–50. None of these conditions should be generalized to every school.'),
        ul('Choose a first-time Mandarin course, intermediate progression or exam-preparation course based on your current level.','Confirm teaching hours, campus, term dates, placement process and the type of certificate.','For a later degree, confirm the separate language, academic and CSCA admission requirements where applicable.'),
        links(['CUMT university profile','/universities/china-university-of-mining-and-technology'],['Jiangnan university profile','/universities/jiangnan-university'],['HIT university profile','/universities/harbin-institute-of-technology'],['ZJUT university profile','/universities/zhejiang-university-of-technology'],['Browse language-related programs','/programs?q=chinese%20language'])),
      section('documents','How do I apply for language study?','Prepare the school’s specific file, not a generic checklist.',
        ul('Passport and academic certificate/transcript, with translation or notarization when requested.','Current HSK or other evidence if required for your level.','Financial support and health/background evidence as stated.','For minors, confirm guardian arrangements and whether the school accepts the applicant’s age.','Confirm official invoice, accommodation and refund terms, then wait for admission and visa documents before travel.')),
    ], faqs:[faq('Can I start without HSK?','Some beginner tracks accept students without prior Chinese; confirm the school’s exact entry rule.'),faq('Which language program is cheapest?','Compare full cost and duration. CUMT and HAUT have competitive published examples; not every student will qualify or get accommodation.'),faq('Is a language scholarship automatically available?','No. Separate official awards have their own eligibility and deadlines.'),faq('Can I transfer directly to a degree after language study?','Not automatically. Apply separately and satisfy target degree requirements.'),faq('Does the course include accommodation?','Only if officially listed and available; some programs require independent housing.')],
    howToSteps:steps(['Choose level and duration','Find beginner, intermediate or exam-prep study.'],['Compare total budget','Include fees, accommodation and living cost.'],['Verify intake and age eligibility','Check official deadline, seats and housing.'],['Prepare and apply','Submit the required documents and wait for admission.'],['Plan arrival','Confirm accommodation, visa and registration.']),
    ctaTitle:'Compare affordable Chinese language options',ctaSubtitle:'Share your age, current Chinese level, education, preferred intake and total budget. We can help shortlist suitable published options.',
    related:related(['/march-2027-intake-china','March intake','Explore official spring schedules.'],['/foundation-vs-direct-bachelor-china','Foundation vs direct degree','Plan the next academic step.'],['/guides/cost-of-living','Living costs','Build a realistic monthly budget.']),
  }),
  zh:base(phaseOneSlugs[2],'zh',{
    title:'2027 年中国高性价比汉语项目：学费及总成本',seoTitle:'2027 年中国汉语项目费用比较 | SICA',description:'比较 2027 年汉语非学历项目官方学费、住宿、保险、申请截止及奖学金。',subtitle:'根据汉语基础、学习时间和预算比较课程，不只看学费。',stats:[{value:'6',label:'官方项目示例'},{value:'6,000 元',label:'学期学费示例'},{value:'11,200 元',label:'年度费用示例'}],quickAnswer:'核查于 2026 年 12 月 27 日，部分 2027 汉语课程公布学费每学期 6,000 元起；河南工业大学公布含住宿、注册、保险合计 11,200 元/学年。实际名额、住房及费用须再次确认。',keyTakeaways:['汉语课程一般为非学历项目。','初学者可选择合适级别，年龄与水平要求各异。','需计算总成本。','资助另有申请条件及截止日。','缴费前核对住宿和退款。'],
    sections:[
      section('cost-comparison','有哪些经济型汉语项目？','以下为人民币公布费用，非实时名额。',table('2027 汉语项目示例',['院校','学费','其他费用','截止','官方通知'],[['中国矿业大学','6,000/学期','双人宿舍 1,500、申请 400、保险 415、教材约 300','1 月 4 日','矿大通知'],['长春理工大学','6,000/学期，12,000/年','住宿 3,000/6,000，申请 400，年度保险 800','12 月 30 日','长理通知'],['河南工业大学','10,000/学年含四人间','注册 400、保险 800','12 月 31 日，可能提前满额','河南工大通知'],['江南大学','7,000/学期，14,000/年','申请 400、保险 400/学期，住宿自理','1 月 8 日','江南通知'],['哈尔滨工业大学','7,300/学期，14,600/年','申请 500、保险 500/学期、住宿 800–1,000/月','春 1 月 15 日、秋 7 月 15 日','哈工大通知'],['浙江工业大学','9,000/学期','注册 400、保险 500；三人间 600/月/人（视名额）','1 月 15 日','浙工大通知']],{'矿大通知':OFFICIAL.cumt,'长理通知':OFFICIAL.cust,'河南工大通知':OFFICIAL.haut,'江南通知':OFFICIAL.jiangnan,'哈工大通知':OFFICIAL.hit,'浙工大通知':OFFICIAL.zjut}),links(['江南大学住宿问答',OFFICIAL.jiangnanHousing]),note('表内截止日为公布的入学申请时间，不是奖学金截止；名额可能提前满。')),
      section('total-budget','总预算如何计算？','不要只看学费。',p('矿大公布费用约 8,615 元/学期，河南工大上述费用 11,200 元/学年；江南大学未含教材和自理住宿为 7,800 元/学期或 15,200 元/年；浙工大未含住宿为 9,900 元/学期。'),ul('另计伙食、交通、水电、教材、签证、体检、旅行。','核对申请费及押金抵扣、退款条款。','资金证明不是额外费用。')),
      section('scholarships','有汉语奖学金吗？','有竞争性项目，不能自动适用于自费课程。',p('国际中文教师奖学金在符合资格的项目中可覆盖学费、住宿、保险及生活补贴。官方 2026 指南所列 2027 年 3 月申请人截止日为 2026 年 10 月 31 日，已过期；后续日期以新通知为准。'),links(['官方奖学金指南',OFFICIAL.clec],['资助比较','/full-vs-partial-scholarships-china'])),
      section('eligibility','零基础可以申请吗？','部分学校有零基础班，需按年龄、学历及水平要求申请。',p('矿大有初级及需要汉语成绩的中级班，哈工大有 16 周课程，江南大学多个水平可选。具体入学要求与后续学位要求分别确认。'),links(['矿大院校页','/universities/china-university-of-mining-and-technology'],['江南大学院校页','/universities/jiangnan-university'],['哈工大院校页','/universities/harbin-institute-of-technology'],['浙工大院校页','/universities/zhejiang-university-of-technology'])),
      section('documents','如何申请？','按具体学校的当期清单。',ul('护照、学历和成绩单、必要翻译。','按要求提交汉语水平、资金证明及健康材料。','未成年人确认监护及年龄资格。','核对正式账单、住宿、退款及签证文件。')),
    ],faqs:[faq('零基础需要 HSK 吗？','部分初级班不要求，按学校规定。'),faq('哪个项目最便宜？','须比较学习时长、住房和实际费用，名额不同。'),faq('汉语课一定有奖学金吗？','不一定，须单独核对资助政策。'),faq('语言课后自动升学吗？','不能自动，须符合学位录取要求。'),faq('都含住宿吗？','仅在通知明确列明且有名额时。')],
    howToSteps:steps(['选择级别与学习时长','比较不同课程。'],['计算总预算','含住宿与其他开支。'],['核对资格','按学校通知。'],['准备材料并提交','等待正式录取。'],['安排抵达','确认住宿与签证。']),ctaTitle:'比较适合你的汉语课程',ctaSubtitle:'提供年龄、学历、当前汉语水平、入学季及预算，预约免费咨询。',related:related(['/march-2027-intake-china','春季入学','官方春季安排。'],['/foundation-vs-direct-bachelor-china','预科与直接学位','规划升学。'],['/guides/cost-of-living','生活成本','估算每月费用。'])
  }),
};

const foundation:LocalizedGuide = {
  en:base(phaseOneSlugs[3],'en',{
    title:'Foundation vs Direct Bachelor’s Admission in China (2027)',seoTitle:'Foundation vs Direct Bachelor’s Admission in China | SICA',description:'Compare foundation preparation with direct bachelor’s entry in China, including official 2027 examples, CSCA, tuition and progression.',subtitle:'Choose the route that fits your academic results, teaching language and readiness for degree admission. Foundation is preparation, not a guaranteed place.',stats:[{value:'11 weeks–1 year',label:'Foundation examples'},{value:'4 years',label:'Typical bachelor duration'},{value:'6',label:'Published pathway examples'}],
    quickAnswer:'Direct bachelor’s admission begins degree study immediately when the university admits a qualified applicant. Foundation or pre-university study adds preparation time and cost, and may offer conditional progression or prepare for a new application. Compare the specific university’s written progression criteria, language tests and CSCA requirements.',
    keyTakeaways:['Foundation is not universally required.','Direct entry avoids an extra preparation semester or year.','Foundation may build academic or language readiness.','Language preparation does not automatically waive CSCA.','Separate foundation and degree funding; verify both.'],
    sections:[
      section('comparison','What is the difference between foundation and direct admission?','The right route depends on the degree program and your current readiness.',
        table('Two routes compared',['Factor','Direct bachelor’s','Foundation / pre-university'],[['Duration','Typically four years; some degrees are longer','Preparation adds roughly 11 weeks to one academic year in reviewed examples'],['Qualification','Bachelor’s degree on successful graduation','Normally a non-degree completion or preparation certificate'],['Language','Meet degree’s accepted language evidence','May provide Chinese or English academic preparation; entry requirements still apply'],['CSCA','Target bachelor’s assessment and subject rules','Preparation may be included; degree-stage assessment may still apply'],['Progression','Begin degree after formal admission','Conditional pathway or separate competitive application'],['Budget','Degree tuition, housing and living expenses','Foundation fees plus subsequent degree costs'],['Scholarship','Apply for eligible undergraduate award','Foundation and degree funding assessed separately']],{}),
        p('If your academic and language results already meet the direct degree requirements and the timeline works, direct entry is usually the simpler and less expensive route. If a meaningful gap remains, compare the preparation value against the extra time and cost.')),
      section('options','Which 2027 foundation options have official notices?','Reviewed on 27 December 2026. Fees are tuition in RMB only, except where explicitly specified.',
        table('Published foundation examples',['University / pathway','Start and duration','Tuition','Deadline','Conditions / official notice'],[
          ['HUST English track','March, 17 weeks','18,000','10 Jan 2027','Official English foundation'],
          ['HUST Chinese track','March, one semester','15,800','10 Jan 2027','HSK3+; Official Chinese foundation'],
          ['Xi’an Jiaotong Chinese track','February, 18 weeks','13,800','15 Jan 2027','HSK2–3; XJTU notice'],
          ['Xi’an Jiaotong Chinese intensive','April, 11 weeks','8,800','12 Mar 2027','HSK4+; XJTU notice'],
          ['BIT Zhuhai Chinese or English','March, semester','15,000','9 Jan 2027','BIT notice'],
          ['Northwestern Polytechnical University English','Autumn, one academic year','25,000','15 Jun 2027','NPU notice']
        ], {'Official English foundation':OFFICIAL.hustEn,'HSK3+; Official Chinese foundation':OFFICIAL.hustZh,'HSK2–3; XJTU notice':OFFICIAL.xjtuFoundation,'HSK4+; XJTU notice':OFFICIAL.xjtuFoundation,'BIT notice':OFFICIAL.bit,'NPU notice':OFFICIAL.nwpuFoundation}),
        p('HUST’s English foundation lists an application fee of 800, insurance 500 and dormitory prices 700–1,200 per month; its Chinese-track spring program lists similar additional charges. BIT Zhuhai lists an application fee of 500 and separate dormitory and insurance costs. Its competitive 50% tuition award has a separate spring deadline of 1 January. These are not guarantees of a place or award.'),
        links(['HUST catalog','/universities/huazhong-university-of-science-and-technology'],['Xi’an Jiaotong catalog','/universities/xian-jiaotong-university'],['NPU catalog','/universities/northwestern-polytechnical-university'])),
      section('progression','Does a foundation certificate guarantee bachelor’s admission?','No. Read the actual pathway agreement before enrolling.',
        p('HUST describes progression after satisfactory preparation and meeting degree admission conditions; its Chinese-track degree pathways specify HSK4 for engineering and HSK5 for business, with the published score threshold. Xi’an Jiaotong’s conditional 1+4 route has distinct assessment requirements, including qualifying Chinese proficiency and CSCA, and is not identical to its standard foundation program. BIT and NPU describe preparation and application or recommendation pathways, not unconditional admission.'),
        ul('What grades, attendance and exit assessments must I meet?','Must I submit another degree application, CSCA score or interview?','Is the target degree seat conditional, and what happens if I fail a requirement?','Are there application fees, refund rules, credits or scholarship reassessments at transition?')),
      section('csca-language','What about CSCA and teaching language?','Check the degree requirements as well as foundation admission.',
        p('The official CSCA guidance describes the undergraduate academic assessment and universities specify subjects. HUST’s published undergraduate guide, for example, lists mathematics plus physics for selected engineering majors and mathematics plus chemistry for selected medical/science majors. Its Chinese-track language requirements differ by subject; English programs list language-test or specifically accepted equivalent evidence. A language certificate waiver does not establish a CSCA waiver.'),
        links(['Official CSCA examination introduction',OFFICIAL.cscaIntro],['Official CSCA calendar',OFFICIAL.csca],['HUST degree prospectus',OFFICIAL.hustBachelor],['SICA CSCA guide','/csca-exam'])),
      section('decision','How do I choose the most sensible route?','Ask SICA to compare a direct option and a foundation option against the same degree goal.',
        ul('Check your high-school academic background and subjects against the degree prerequisites.','Compare your existing language-test score and preparation time.','Confirm exam dates, results, entrance deadlines and what happens if the January or March timeline is too short.','Budget the preparation course plus all subsequent degree years, accommodation and living costs.','Compare potential award conditions rather than assuming a foundation scholarship carries forward.'),
        links(['Explore bachelor’s programs','/programs'],['Spring intake','/march-2027-intake-china'],['Autumn timeline','/september-2027-intake-china'])),
    ],faqs:[faq('Is foundation mandatory?','No. Eligible students can apply directly where the program permits it.'),faq('Can I study foundation in English?','Yes, several verified 2027 notices include English tracks. Confirm English evidence and intended degree.'),faq('Can I begin foundation in March and bachelor’s in September?','Potentially, only if the program finishes in time and you fulfil degree admission criteria and deadlines.'),faq('Does foundation waive CSCA?','Not automatically. Check the target degree’s assessment conditions.'),faq('Can foundation have a scholarship?','Some courses offer separate competitive awards; BIT Zhuhai lists one example. Degree funding is a different decision.'),faq('Which is cheaper?','Direct entry avoids an extra preparation stage. Foundation may be valuable if it solves a specific readiness gap.')],
    howToSteps:steps(['Identify target degree','Check subjects and teaching language.'],['Assess readiness','Review academic and language evidence.'],['Compare pathway rules','Ask the university for written progression, CSCA and fee conditions.'],['Budget both routes','Include foundation and degree tuition plus living expenses.'],['Apply for the preferred route','Follow published deadlines and formal admissions decisions.']),
    ctaTitle:'Choose the right route to your degree',ctaSubtitle:'Bring your academic results, language evidence, major and budget to a free consultation. Compare direct entry and foundation pathways without assuming guaranteed admission.',
    related:related(['/march-2027-intake-china','March intake','Check spring application timing.'],['/september-2027-intake-china','September intake','Plan direct autumn entry.'],['/affordable-chinese-language-programs-china','Language programs','Compare non-degree language study.'])
  }),
  zh:base(phaseOneSlugs[3],'zh',{
    title:'2027 年中国本科：预科与直接录取如何选择？',seoTitle:'中国本科预科与直接录取比较 | SICA',description:'比较预科与直接本科录取，了解 2027 官方项目、费用、CSCA 与升学条件。',subtitle:'根据学术背景、授课语言及入学考试准备程度选择；预科不保证升学。',stats:[{value:'11 周–1 年',label:'预科时长示例'},{value:'4 年',label:'常见本科年限'},{value:'6',label:'官方项目示例'}],quickAnswer:'符合目标院校录取要求可申请直接本科。预科提供额外语言及学术准备，需要额外时间和费用；后续可能为有条件升学或单独申请，不是自动录取。',keyTakeaways:['预科不是所有学校的必经阶段。','直接入学可省去预科学期。','预科帮助补足准备差距。','不自动豁免 CSCA。','预科和本科资助应分别核对。'],
    sections:[
      section('comparison','预科与直接本科有何区别？','根据目标专业及准备程度比较。',table('两条路径',['项目','直接本科','预科'],[['时间','通常 4 年','另加 11 周至 1 学年'],['证书','顺利毕业取得学位','通常为非学历结业证明'],['语言','须符合学位要求','可能提供语言准备，但仍有入学要求'],['CSCA','按专业要求','可能准备考试，学位阶段仍须核实'],['升学','正式录取即开始本科','有条件升学或另行申请'],['费用','学位及生活费','预科费用再加学位及生活费'],['奖学金','本科资助','预科与本科资助分别评定']],{})),
      section('options','有哪些官方预科项目？','2026 年 12 月 27 日核查；表中为人民币学费。',table('2027 预科示例',['院校','时间','学费','截止','官方通知'],[['华中科技大学英语预科','3 月 17 周','18,000','1 月 10 日','华科英语'],['华中科技大学中文预科 HSK3+','3 月一学期','15,800','1 月 10 日','华科中文'],['西安交大 HSK2–3','2 月 18 周','13,800','1 月 15 日','西交预科'],['西安交大 HSK4+','4 月 11 周','8,800','3 月 12 日','西交预科'],['北理工珠海中／英语预科','3 月一学期','15,000','1 月 9 日','北理珠海'],['西北工业大学英语预科','秋季一学年','25,000','6 月 15 日','西工大预科']],{'华科英语':OFFICIAL.hustEn,'华科中文':OFFICIAL.hustZh,'西交预科':OFFICIAL.xjtuFoundation,'北理珠海':OFFICIAL.bit,'西工大预科':OFFICIAL.nwpuFoundation}),p('住宿、申请、保险等另计。北理珠海 50% 预科学费奖学金是竞争性资助，春季奖学金 1 月 1 日截止，不能保证获得。'),links(['华科院校目录','/universities/huazhong-university-of-science-and-technology'],['西交院校目录','/universities/xian-jiaotong-university'],['西工大院校目录','/universities/northwestern-polytechnical-university'])),
      section('progression','预科结业是否保证升入本科？','不是，按书面条件决定。',p('华科需完成课程并满足学位要求，中文工科及商科不同 HSK 条件；西交有区别于一般预科的有条件 1+4 项目，含考核、语言及 CSCA 要求。'),ul('核对成绩、出勤、考核、后续申请及面试。','确认未达条件的安排、费用、退款与奖学金续评。')),
      section('csca-language','本科考试与授课语言如何核对？','预科训练不能替代规定的本科入学考核。',p('例如华科公布部分工程专业数学及物理、部分医药专业数学及化学要求；英语和中文专业的语言证据不同。'),links(['CSCA 官方考试说明',OFFICIAL.cscaIntro],['官方日程',OFFICIAL.csca],['华科本科通知',OFFICIAL.hustBachelor])),
      section('decision','如何选择？','将直接本科与预科按同一个学位目标比较。',ul('核对高中科目及学业成绩。','比较语言证书及考试时间。','计算预科加后续学位各年费用。','书面确认升学及奖学金条件。'),links(['浏览专业','/programs'],['3 月入学','/march-2027-intake-china'],['9 月入学','/september-2027-intake-china'])),
    ],faqs:[faq('所有学生都须读预科吗？','不是，符合条件可直接申请。'),faq('有英语预科吗？','有，按具体院校要求。'),faq('3 月预科后能否 9 月升本科？','可能，但须按时完成并满足各项录取条件。'),faq('预科免考 CSCA 吗？','不会自动免除。'),faq('预科有奖学金吗？','个别项目有竞争性奖学金，学位资助另行决定。'),faq('哪条路径更便宜？','直接入学通常免额外预科费用，但预科适合有准备差距的学生。')],
    howToSteps:steps(['确定本科目标','核对专业及语言。'],['评估准备程度','核对学业和语言成绩。'],['问清升学条件','确认考核、CSCA 与费用。'],['计算路径总成本','包括后续学位。'],['按时申请','等待正式录取。']),ctaTitle:'选择适合你的升学路径',ctaSubtitle:'带上学历、语言成绩、目标专业与预算，预约免费咨询。',related:related(['/march-2027-intake-china','3 月入学','春季申请。'],['/september-2027-intake-china','9 月入学','秋季申请。'],['/affordable-chinese-language-programs-china','汉语课程','比较语言学习。'])
  }),
};

const funding:LocalizedGuide = {
  en:base(phaseOneSlugs[4],'en',{
    title:'Full vs Partial Scholarships in China (2027): Coverage and Real Cost',seoTitle:'Full vs Partial Scholarships in China 2027 | SICA',description:'Compare full funding, tuition waivers, partial scholarships, official 2027 awards and realistic out-of-pocket student budgets.',subtitle:'A 100% tuition waiver is not necessarily a fully funded scholarship. Compare the actual award letter, uncovered expenses and annual renewal criteria.',stats:[{value:'100%',label:'Tuition waiver ≠ full funding'},{value:'2,500–3,500',label:'RMB/month CSC full stipend by level'},{value:'2027',label:'Published award examples'}],
    quickAnswer:'A full CSC award commonly covers awarded tuition, accommodation or an approved housing subsidy, living stipend and medical insurance. Partial awards may cover tuition alone, part of tuition, housing or another defined subset. Review the exact award and renewal terms; no scholarship can guarantee every personal expense is paid.',
    keyTakeaways:['Do not compare awards by tuition percentage alone.','Type A and Type B application channels are not identical award coverage.','Check whether housing, insurance and cash stipend are included.','Some awards are first-year only or annually reassessed.','Always keep a budget for startup costs and uncovered living expenses.'],
    sections:[
      section('coverage','What does full funding actually cover?','Read the award schedule rather than relying on a marketing label.',
        table('Coverage reference',['Cost','Full CSC example','Tuition-only / partial example'],[['Tuition','Awarded tuition covered','Some or all tuition may be waived'],['Accommodation','University housing or designated subsidy','May be wholly your responsibility'],['Living stipend','Standard full-award rates by degree: RMB 2,500 bachelor, 3,000 master, 3,500 doctorate per month','May be reduced or absent'],['Medical insurance','Included under the full standard award','Check whether specifically included'],['Flights, visa, documents and personal spending','Do not assume coverage','Budget separately'],['Renewal','Eligibility and annual review apply','May cover one year, be renewable or nonrenewable']],{}),
        links(['UIBE official 2027 Chinese Government Scholarship guide',OFFICIAL.uibe],['Zhejiang University 2027 graduate CSC notice',OFFICIAL.zju]),
        p('Typical CSC degree categories have age and prior-degree requirements, commonly under 25 for bachelor’s, under 35 for master’s and under 40 for doctoral study. Verify current nationality, health, academic and language rules for the specific program and receiving authority.')),
      section('examples','What are some published 2027 scholarship types?','These examples illustrate coverage differences; selection, degree level and deadline vary.',
        table('Official award examples',['Institution / award','Coverage described','Published timing','Official notice'],[
          ['Zhejiang University graduate CSC Type B','Tuition, accommodation/subsidy, stipend, insurance; university nomination is not final award','31 Dec 2026, China time','ZJU CSC'],
          ['Shanghai Ocean University undergraduate SGS A / B','A: tuition + shared dorm + insurance + 2,500 monthly; B: tuition + insurance only','General 30 May 2027; separate award deadlines may apply','SHOU notice'],
          ['SHOU President B / C','B: 50% tuition + shared dorm + insurance; C: 50% tuition only','General 30 May 2027; verify scheme','SHOU notice'],
          ['Xiamen University scholarship tiers','First: tuition + degree-based stipend; second: full tuition only; third: 50% tuition','1 Dec 2026 – 30 Apr 2027','XMU notice'],
          ['Xi’an Jiaotong nonmedical undergraduate awards','100%, 75%, 50%, 25%, 10% first-year tuition reduction; reassessed','Verify application route','XJTU notice'],
          ['University of Science and Technology Beijing Chancellor award','Full or partial for eligible degree levels; bachelor CSCA','1 Nov 2026 – 30 Apr 2027','USTB notice']
        ],{'ZJU CSC':OFFICIAL.zju,'SHOU notice':OFFICIAL.shou,'XMU notice':OFFICIAL.xmu,'XJTU notice':OFFICIAL.xjtuScholarship,'USTB notice':OFFICIAL.ustb}),
        note('Do not assume XMU first-tier housing or insurance is included when the stated award list specifies tuition and stipend. Confirm award details and renewal in writing.'),
        links(['Zhejiang catalog','/universities/zhejiang-university'],['Xiamen catalog','/universities/xiamen-university'],['USTB catalog','/universities/university-of-science-and-technology-beijing'],['SICA scholarship directory','/scholarships'])),
      section('budget','How much will I actually pay?','Illustration, not a guaranteed invoice. The Shanghai Ocean notice publishes bachelor tuition 20,000/year, double accommodation 6,600/year, insurance 800/year, application 400. Assume 2,000/month × 12 = 24,000 personal living budget; not a university cost estimate.',
        table('Illustrative annual cash budget before extras (RMB)',['Award example','Tuition owed','Dorm owed','Insurance + application','Assumed living','Total'],[
          ['Self-funded','20,000','6,600','1,200','24,000','51,800'],
          ['100% tuition + insurance','0','6,600','400','24,000','31,000'],
          ['50% tuition + housing + insurance','10,000','0','400','24,000','34,400'],
          ['50% tuition only','10,000','6,600','1,200','24,000','41,800']
        ],{}),
        p('The calculation assumes the published housing option is available and the award covers the listed items for the full year. It excludes flights, visa, documents, books, deposits, utilities and emergencies. Full CSC or SGS A can include a fixed stipend; keep startup cash for registration and living costs before the first payment, and budget any spending above the allowance.')),
      section('apply','How should I apply for the right award?','Choose the eligible route and match all applicable deadlines.',
        ul('Type A: use the receiving authority’s local instructions and the CSC system as required. Bilateral awards can have different coverage and local deadlines.','Type B: apply through the university call and required CSC portal steps. Check degree and major eligibility; nomination is not final selection.','Provincial or university awards: confirm whether admission and funding require separate forms and whether the award is renewable.','Prepare passport, diploma/transcript, language evidence, study plan, graduate references and supervisor documents if required, required health/background evidence and undergraduate CSCA.','Wait for formal admission and itemized award; compare actual uncovered fees and restrictions on concurrent funding.'),
        links(['Campus China official site',OFFICIAL.campusChina],['SICA CSC country deadline tracker','/csc-scholarship-deadlines-2027-2028'],['CSCA guide','/csca-exam'])),
      section('decision','How can I compare two offers fairly?','Calculate the total cost under each written award and confirm the conditions.',
        ul('List every year’s tuition, dorm, insurance, one-time fees and monthly living cost.','Subtract only explicit, awarded waivers or stipends. Do not treat a possible future award as guaranteed.','Ask about GPA, attendance, conduct, annual reviews and consequences of losing an award.','Compare academics, language, completion requirements and your available funds. Do not depend on unapproved student employment for essential costs.')),
    ],faqs:[faq('Is 100% tuition fully funded?','No. Housing, insurance, living stipend and other costs may be separate.'),faq('Is every Type B scholarship full?','No; the specific program and award determine coverage.'),faq('Can I get a partial scholarship with a low GPA?','Eligibility and competitiveness depend on the institution and award; no outcome is guaranteed.'),faq('Is airfare included?','Only if explicitly included in the award.'),faq('Can I combine two scholarships?','Check each award’s restrictions; simultaneous funding may be prohibited.'),faq('Are scholarships renewed automatically?','Not necessarily. Some are first-year only or require annual review.')],
    howToSteps:steps(['Select your target degree','Choose major, level, language and intake.'],['Check eligibility','Use official notice, award coverage and deadline.'],['Compare total cost','Estimate uncovered costs and living budget.'],['Prepare and submit file','Follow every application and required assessment.'],['Confirm written award','Review terms, fees, renewal and stipend timing before accepting.']),
    ctaTitle:'Find scholarship options within your budget',ctaSubtitle:'Share academic results, intended degree and annual budget. A free counselling session can help compare award categories and realistic out-of-pocket costs.',
    related:related(['/guides/scholarships','Scholarship application guide','Understand the different application routes.'],['/september-2027-intake-china','September 2027 deadlines','Plan applications before scholarship cutoffs.'],['/affordable-chinese-language-programs-china','Affordable language study','Compare another study route.'])
  }),
  zh:base(phaseOneSlugs[4],'zh',{
    title:'2027 年中国全额与部分奖学金：资助范围和实际成本',seoTitle:'中国全额与部分奖学金费用比较 | SICA',description:'比较全额、学费减免及部分奖学金的覆盖范围、2027 官方项目和自付预算。',subtitle:'全免学费不等于全额资助。核对正式奖学金通知、续评及自付费用。',stats:[{value:'100%',label:'免学费≠全额资助'},{value:'2,500–3,500 元',label:'CSC 全额月补贴标准示例'},{value:'2027',label:'官方奖学金示例'}],quickAnswer:'CSC 全额奖学金通常包含获资助学费、住宿或规定补贴、生活费和医疗保险。部分奖学金可能仅免除学费或其一部分，或包含其他明确的项目。以正式通知覆盖范围、资助时长及续评条件为准。',keyTakeaways:['不能只比较学费减免百分比。','Type A 与 Type B 是申请渠道，并非统一资助范围。','核对住房、保险及生活补贴。','部分奖学金仅限首年或每年续评。','准备启动资金及未覆盖的生活费。'],
    sections:[
      section('coverage','全额资助包括什么？','以具体资助通知为准。',table('覆盖范围比较',['费用','CSC 全额示例','部分／仅免学费'],[['学费','获资助学费免除','部分或全部减免'],['住宿','指定住宿或补贴','可能自付'],['生活费','本科 2,500、硕士 3,000、博士 3,500 元/月（标准全额示例）','可能无或较少'],['保险','标准全额包含','需确认'],['旅行、签证、材料、个人开支','不自动包含','另计'],['续评','符合年度要求','可能仅首年或需续评']],{}),links(['对外经贸大学 CSC 官方指南',OFFICIAL.uibe],['浙江大学研究生 CSC',OFFICIAL.zju])),
      section('examples','2027 年有哪些官方奖学金示例？','不同院校、学历层次、奖项与期限不同。',table('奖项示例',['院校及奖项','覆盖范围','时间','通知'],[['浙江大学研究生 CSC Type B','学费、住宿或补贴、生活费、保险','2026-12-31','浙大 CSC'],['上海海洋大学 SGS A/B','A 含学费、共享住宿、保险、每月 2,500；B 仅学费及保险','一般申请 2027-05-30，奖项另查','上海海大通知'],['上海海洋大学校长奖 B/C','B 50% 学费+住宿及保险；C 50% 学费','一般申请 2027-05-30，奖项另查','上海海大通知'],['厦门大学奖学金','一等学费及生活补贴；二等全免学费；三等 50% 学费','2026-12-01 至 2027-04-30','厦大通知'],['西安交大非医学本科','首年学费 100/75/50/25/10% 减免，续评','核对渠道','西交通知'],['北京科技大学校长奖','全额或部分，按层次；本科 CSCA','2026-11-01 至 2027-04-30','北科通知']],{'浙大 CSC':OFFICIAL.zju,'上海海大通知':OFFICIAL.shou,'厦大通知':OFFICIAL.xmu,'西交通知':OFFICIAL.xjtuScholarship,'北科通知':OFFICIAL.ustb}),note('厦大一等所列学费及补贴不代表注明了住宿及保险；须书面确认。'),links(['浙大院校目录','/universities/zhejiang-university'],['厦大院校目录','/universities/xiamen-university'],['奖学金目录','/scholarships'])),
      section('budget','实际自付多少钱？','示例非账单：上海海洋大学公布本科 20,000 元/年、双人宿舍 6,600、保险 800、申请 400；假设个人生活费 2,000×12=24,000 元（非学校官方估算）。',table('年度预算示例（元，不含其他开支）',['奖项','学费','住宿','保险及申请','假设生活','合计'],[['自费','20,000','6,600','1,200','24,000','51,800'],['全免学费及保险','0','6,600','400','24,000','31,000'],['50% 学费+住宿及保险','10,000','0','400','24,000','34,400'],['仅 50% 学费','10,000','6,600','1,200','24,000','41,800']],{}),p('假设住宿可获得且资助覆盖全年。不含机票、签证、文件、教材、押金、水电及应急费用。全额奖学金补贴发放前仍需准备现金。')),
      section('apply','如何申请不同奖学金？','按实际渠道和截止日办理。',ul('Type A：本国受理单位与 CSC 的官方要求。','Type B：院校官方招生与 CSC 系统，提名并非最终获奖。','地方及校级：确认是否单独申请及是否续评。','准备护照、学历成绩、语言、研究计划、必要推荐及本科 CSCA 等。'),links(['CSC 官方平台',OFFICIAL.campusChina],['各国截止日','/csc-scholarship-deadlines-2027-2028'],['CSCA 指南','/csca-exam'])),
      section('decision','怎样公平比较录取？','以书面资助范围计算各年度实际自付金额。',ul('逐项列出学费、住宿、保险、生活费及一次性费用。','只减去确认已获的减免或补贴。','核对成绩、出勤及续评条款。','勿将未经许可的打工作为必要生活资金。')),
    ],faqs:[faq('全免学费就是全额吗？','不是，可能不含住宿、保险及生活补贴。'),faq('Type B 一定全额吗？','以具体项目覆盖为准。'),faq('低绩点能申请吗？','取决于资格和竞争程度，不能保证。'),faq('机票是否包含？','仅在奖学金文件明确列明时。'),faq('能同时获得两份资助吗？','核对各资助限制，可能禁止。'),faq('奖学金会自动续评吗？','不一定，部分仅首年，或需满足年度审核。')],
    howToSteps:steps(['明确学位及专业','选择入学季与授课语言。'],['核查资格','阅读官方政策、覆盖及截止。'],['估算实际成本','计算未覆盖费用。'],['按要求提交','准备材料及考试。'],['确认书面资助','核对续评、费用及补贴。']),ctaTitle:'寻找符合预算的奖学金方案',ctaSubtitle:'提供学历、成绩、所需学位和年度预算，预约免费咨询。',related:related(['/guides/scholarships','奖学金申请指南','了解申请渠道。'],['/september-2027-intake-china','秋季入学','提前安排申请。'],['/affordable-chinese-language-programs-china','经济型汉语课程','比较其他学习方向。'])
  }),
};

export const phaseOneGuides: Record<PhaseOneSlug, LocalizedGuide> = {
  'march-2027-intake-china':march,
  'september-2027-intake-china':september,
  'affordable-chinese-language-programs-china':language,
  'foundation-vs-direct-bachelor-china':foundation,
  'full-vs-partial-scholarships-china':funding,
};

const icons: GuideCard['icon'][] = ['calendar-clock','calendar-clock','wallet','graduation-cap','award'];
export function phaseOneCards(locale: Locale): GuideCard[] {
  return phaseOneSlugs.map((slug,i) => {
    const guide = phaseOneGuides[slug][locale];
    return {slug,href:'/'+slug,icon:icons[i],category:'listicle',title:guide.title,subtitle:guide.description,readTime:locale==='zh'?'约 6 分钟':'6 min read',highlight:locale==='zh'?'2027 年入学规划':'2027 application planning'};
  });
}
